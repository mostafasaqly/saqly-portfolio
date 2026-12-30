import { Group, MathUtils, Mesh, Raycaster, Vector3 } from 'three';
import { Stage, StageOptions } from '../../../shared/three/stage';
import {
  approach,
  centredText,
  decal,
  drawnTexture,
  easeOut,
  plastic,
  replaceTexture,
  roundedBox,
} from '../../../shared/three/kit';
import type { PointerStage } from '../../../shared/three/mount-stage';

export interface Book {
  id: string;
  title: string;
  /** Printed at the foot of the spine. */
  length: string;
  /** 0 to 1: how thick the book is. */
  weight: number;
}

interface BookshelfOptions extends StageOptions {
  books: Book[];
  dark: boolean;
  onPick: (id: string) => void;
}

interface Volume {
  id: string;
  group: Group;
  spine: Mesh;
  width: number;
  height: number;
  light: boolean;
  x: number;
  pull: number;
}

const DEPTH = 2.3;
const GAP = 0.05;
const INTRO_SECONDS = 1.9;
const COVERS = ['#3b4558', '#1d55e0', '#e6e9ef', '#98a2b5', '#1d55e0', '#ee8a06'];
const HEIGHTS = [3.3, 3.6, 3.2, 3.45, 3.85, 3.6];

/** Every track is a book, as thick as it is long. Clicking one opens its card. */
export class BookshelfScene extends Stage implements PointerStage {
  private readonly shelf = new Group();
  private readonly volumes: Volume[] = [];
  private readonly board = plastic('#2d374a', { roughness: 0.55 });
  private readonly raycaster = new Raycaster();
  private readonly shelfWidth: number;

  private hovered: string | null = null;
  private intro = 0;
  private yaw = -0.42;
  private pitch = 0.16;

  constructor(
    canvas: HTMLCanvasElement,
    private readonly options: BookshelfOptions,
  ) {
    super(canvas, options);
    this.camera.fov = 22;
    this.intro = this.reducedMotion ? INTRO_SECONDS : 0;

    const widths = options.books.map((book) => 0.56 + book.weight * 0.72);
    const total = widths.reduce((sum, width) => sum + width + GAP, -GAP);
    this.shelfWidth = total + 0.9;
    let x = -total / 2;
    options.books.forEach((book, index) => {
      this.addBook(book, index, x + widths[index] / 2, widths[index]);
      x += widths[index] + GAP;
    });

    const plank = roundedBox(this.shelfWidth, 0.24, DEPTH + 0.7, 0.09, this.board);
    plank.position.y = -0.12;
    this.shelf.add(plank);
    this.shelf.position.y = -1.75;
    const pivot = new Group();
    pivot.add(this.shelf);
    this.scene.add(pivot);

    this.keyLight.position.set(-4, 8, 8);
    this.keyLight.shadow.mapSize.set(2048, 2048);
    Object.assign(this.keyLight.shadow.camera, {
      left: -6,
      right: 6,
      top: 6,
      bottom: -6,
      near: 1,
      far: 24,
    });
    this.setTheme(options.dark);
    this.setBooks(options.books);
    this.start();
  }

  get clickable(): boolean {
    return this.hovered !== null;
  }

  setTheme(dark: boolean): void {
    this.board.color.set(dark ? '#2d374a' : '#b9c2d1');
    this.invalidate();
  }

  setBooks(books: Book[]): void {
    books.forEach((book, index) => {
      const { spine, width, height, light } = this.volumes[index];
      const unit = 200;
      // Spine titles start at the top, so they are drawn lying down and an
      // Arabic one is turned the other way.
      const arabic = /[\u0600-\u06ff]/.test(book.length);
      const along = (part: number) => (arabic ? 1 - part : part);
      spine.rotation.z = arabic ? Math.PI / 2 : -Math.PI / 2;
      replaceTexture(
        spine,
        drawnTexture(height * unit, width * unit, (context) => {
          const w = height * unit;
          const h = width * unit;
          context.direction = arabic ? 'rtl' : 'ltr';
          context.fillStyle = light ? '#1c2230' : '#ffffff';
          centredText(context, book.title, w * along(0.42), h / 2, 66, w * 0.64);
          context.globalAlpha = 0.85;
          centredText(context, book.length, w * along(0.89), h / 2, 44, w * 0.17, undefined, 500);
          context.fillRect(w * along(0.79) - 2, h * 0.2, 4, h * 0.6);
        }),
      );
    });
    this.invalidate();
  }

  hover(active: boolean): void {
    this.hovered = null;
    if (active) {
      this.raycaster.setFromCamera(this.pointer, this.camera);
      const hit = this.raycaster.intersectObjects(
        this.volumes.map((volume) => volume.group),
        true,
      )[0];
      const volume = this.volumes.find((item) => item.group === hit?.object.parent);
      this.hovered = volume?.id ?? null;
    } else {
      this.pointer.set(0, 0);
    }
    this.invalidate();
  }

  click(): void {
    if (this.hovered) {
      this.options.onPick(this.hovered);
    }
  }

  protected layout(): void {
    const half = Math.tan(MathUtils.degToRad(this.camera.fov / 2));
    const distance = Math.max(
      (this.shelfWidth + 1.1) / (2 * half * this.camera.aspect),
      5.4 / (2 * half),
    );
    this.camera.position.copy(new Vector3(0, 0.35, distance + 1));
    this.camera.lookAt(0, 0.1, 0);
    this.camera.updateMatrixWorld(true);
  }

  protected update(delta: number): boolean {
    this.intro = Math.min(INTRO_SECONDS, this.intro + delta);
    let moving = this.intro < INTRO_SECONDS;

    this.volumes.forEach((volume, index) => {
      const arrived = easeOut((this.intro - 0.1 - index * 0.13) / 0.9);
      const target = volume.id === this.hovered ? 1 : 0;
      volume.pull = this.reducedMotion ? target : approach(volume.pull, target, 9, delta);
      moving ||= Math.abs(volume.pull - target) > 0.003;
      volume.group.position.set(
        volume.x,
        volume.height / 2 + (1 - arrived) * 4 + volume.pull * 0.12,
        volume.pull * 0.95,
      );
      volume.group.rotation.set(volume.pull * 0.12, 0, (1 - arrived) * 0.5);
      volume.group.visible = arrived > 0;
    });

    const lean = this.reducedMotion ? 0 : 1;
    const yawTarget = -0.42 + this.pointer.x * 0.2 * lean;
    const pitchTarget = 0.16 - this.pointer.y * 0.08 * lean;
    this.yaw = approach(this.yaw, yawTarget, 5, delta);
    this.pitch = approach(this.pitch, pitchTarget, 5, delta);
    this.shelf.parent!.rotation.set(this.pitch, this.yaw, 0);

    return (
      moving ||
      Math.abs(this.yaw - yawTarget) > 0.0005 ||
      Math.abs(this.pitch - pitchTarget) > 0.0005
    );
  }

  private addBook(book: Book, index: number, x: number, width: number): void {
    const height = HEIGHTS[index % HEIGHTS.length];
    const color = COVERS[index % COVERS.length];
    const cover = plastic(color, { roughness: 0.5 });
    const group = new Group();

    // Two boards and a spine around a block of paper.
    for (const side of [-1, 1]) {
      const board = roundedBox(0.07, height, DEPTH, 0.03, cover);
      board.position.x = side * (width / 2 - 0.035);
      group.add(board);
    }
    const back = roundedBox(width, height, 0.1, 0.045, cover);
    back.position.z = DEPTH / 2;
    const paper = roundedBox(
      width - 0.13,
      height - 0.14,
      DEPTH - 0.08,
      0.01,
      plastic('#efece4', { roughness: 0.9, clearcoat: 0 }),
    );
    paper.position.z = -0.03;
    const spine = decal(height, width, drawnTexture(1, 1, () => {}));
    spine.position.z = DEPTH / 2 + 0.052;
    group.add(back, paper, spine);
    this.shelf.add(group);

    this.volumes.push({
      id: book.id,
      group,
      spine,
      width,
      height,
      light: color === '#e6e9ef' || color === '#98a2b5',
      x,
      pull: 0,
    });
  }
}

import {
  Color,
  CylinderGeometry,
  InstancedMesh,
  MathUtils,
  Matrix4,
  Mesh,
  Plane,
  Quaternion,
  Raycaster,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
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

export interface AuditoriumContent {
  total: string;
  totalLabel: string;
  block: string;
}

interface AuditoriumOptions extends StageOptions {
  content: AuditoriumContent;
  dark: boolean;
}

interface Seat {
  position: Vector3;
  turn: number;
  block: number;
  delay: number;
}

const BLOCKS_PER_TIER = 5;
const SEATS_PER_BLOCK = 100;
const BLOCK_ANGLE = 0.5;
const AISLE = 0.05;
/** Radius of every row, front tier and back tier. */
const TIERS = [
  [7.4, 8.25, 9.1, 9.95, 10.8, 11.65, 12.5, 13.35, 14.2, 15.05],
  [17, 17.85, 18.7, 19.55, 20.4, 21.25],
];
const FIRST_ROW = TIERS[0][0];
const RISE = 0.4;
const INTRO_SECONDS = 2.4;
/** Neighbouring blocks differ a little, so that each course can be made out. */
const BLUES = ['#2563eb', '#4f86f7'];

/**
 * One seat for every enrolment in the offer: ten blocks, one per course, of a
 * hundred seats each. Pointing at a block raises it.
 */
export class AuditoriumScene extends Stage implements PointerStage {
  readonly clickable = false;

  private readonly seats: Seat[] = [];
  private readonly mesh: InstancedMesh;
  private readonly lift = new Float32Array(TIERS.length * BLOCKS_PER_TIER);
  private readonly raycaster = new Raycaster();
  private readonly floor = new Plane(new Vector3(0, 1, 0), -2.4);
  private readonly hit = new Vector3();
  private readonly board = plastic('#1a2130', { roughness: 0.5 });
  private readonly stand = plastic('#2d374a', { roughness: 0.55 });
  private readonly face: Mesh;

  private content: AuditoriumContent;
  private dark: boolean;
  private active = -1;
  private intro = 0;
  private yaw = 0;
  private readonly blues = BLUES.map((blue) => new Color(blue));
  private readonly accent = new Color('#ee8a06');

  constructor(canvas: HTMLCanvasElement, options: AuditoriumOptions) {
    super(canvas, options);
    this.content = options.content;
    this.dark = options.dark;
    this.intro = this.reducedMotion ? INTRO_SECONDS : 0;
    this.camera.fov = 26;
    // A narrow canvas moves the camera far back to fit the whole hall.
    this.camera.far = 300;

    this.placeSeats();
    const seat = new RoundedBoxGeometry(0.46, 0.16, 0.46, 2, 0.06);
    const back = new RoundedBoxGeometry(0.46, 0.62, 0.13, 2, 0.05);
    back.translate(0, 0.26, 0.2);
    this.mesh = new InstancedMesh(
      mergeGeometries([seat, back]),
      plastic('#ffffff', { roughness: 0.55, clearcoat: 0.15 }),
      this.seats.length,
    );
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    // Instances move away from the origin, which the bounds do not know about.
    this.mesh.frustumCulled = false;
    this.scene.add(this.mesh);

    const screen = roundedBox(17, 9.4, 0.6, 0.3, this.board);
    const frame = roundedBox(17.7, 10.1, 0.5, 0.4, this.stand);
    screen.position.set(0, 6.6, -2);
    frame.position.set(0, 6.6, -2.15);
    const podium = new Mesh(new CylinderGeometry(6, 6.2, 0.6, 64, 1, false, -Math.PI / 2, Math.PI), this.stand);
    podium.position.set(0, 0, -1.6);
    podium.castShadow = podium.receiveShadow = true;
    this.face = decal(16, 8.67, drawnTexture(1, 1, () => {}));
    this.face.position.set(0, 6.6, -1.68);
    this.scene.add(screen, frame, podium, this.face);

    this.keyLight.position.set(-14, 28, 20);
    this.keyLight.target.position.set(0, 0, 8);
    this.scene.add(this.keyLight.target);
    this.keyLight.shadow.mapSize.set(2048, 2048);
    this.keyLight.shadow.normalBias = 0.05;
    Object.assign(this.keyLight.shadow.camera, {
      left: -28,
      right: 28,
      top: 24,
      bottom: -24,
      near: 1,
      far: 80,
    });

    this.setTheme(this.dark);
    this.start();
  }

  setTheme(dark: boolean): void {
    this.dark = dark;
    this.board.color.set(dark ? '#161c29' : '#1f2839');
    this.stand.color.set(dark ? '#4a5872' : '#c6cedb');
    this.draw();
    this.invalidate();
  }

  setContent(content: AuditoriumContent): void {
    this.content = content;
    this.draw();
    this.invalidate();
  }

  hover(active: boolean): void {
    let next = -1;
    if (active) {
      this.raycaster.setFromCamera(this.pointer, this.camera);
      if (this.raycaster.ray.intersectPlane(this.floor, this.hit)) {
        const radius = Math.hypot(this.hit.x, this.hit.z);
        const block = Math.floor(
          Math.atan2(this.hit.x, this.hit.z) / BLOCK_ANGLE + BLOCKS_PER_TIER / 2,
        );
        const tier = TIERS.findIndex((rows) => radius > rows[0] - 1 && radius < rows.at(-1)! + 1);
        if (tier >= 0 && block >= 0 && block < BLOCKS_PER_TIER) {
          next = tier * BLOCKS_PER_TIER + block;
        }
      }
    } else {
      this.pointer.set(0, 0);
    }
    if ((next < 0) !== (this.active < 0)) {
      this.active = next;
      this.draw();
    }
    this.active = next;
    this.invalidate();
  }

  click(): void {}

  protected layout(): void {
    // Wide enough for the back row, whatever the shape of the canvas.
    const half = Math.tan(MathUtils.degToRad(this.camera.fov / 2));
    const distance = Math.max(47 / (2 * half * this.camera.aspect), 27 / (2 * half));
    const target = new Vector3(0, 3.4, 7);
    const elevation = 0.7;
    this.camera.position.set(
      Math.sin(this.yaw) * distance * Math.cos(elevation),
      target.y + Math.sin(elevation) * distance,
      target.z + Math.cos(this.yaw) * distance * Math.cos(elevation),
    );
    this.camera.lookAt(target);
    this.camera.updateMatrixWorld(true);
  }

  protected update(delta: number): boolean {
    this.intro = Math.min(INTRO_SECONDS, this.intro + delta);
    const yawTarget = this.reducedMotion ? 0 : this.pointer.x * 0.14;
    this.yaw = approach(this.yaw, yawTarget, 5, delta);
    this.layout();

    let moving = this.intro < INTRO_SECONDS || Math.abs(this.yaw - yawTarget) > 0.0005;
    this.lift.forEach((value, block) => {
      const target = block === this.active ? 1 : 0;
      this.lift[block] = approach(value, target, 10, delta);
      moving ||= Math.abs(this.lift[block] - target) > 0.004;
    });

    const matrix = new Matrix4();
    const position = new Vector3();
    const scale = new Vector3();
    const rotation = new Quaternion();
    const up = new Vector3(0, 1, 0);
    const color = new Color();
    this.seats.forEach((seat, index) => {
      const arrived = easeOut((this.intro - seat.delay) / 0.7);
      const lift = this.lift[seat.block];
      position.copy(seat.position);
      position.y += lift * 1.1 + (1 - arrived) * 5;
      scale.setScalar(Math.max(0.0001, arrived));
      matrix.compose(position, rotation.setFromAxisAngle(up, seat.turn), scale);
      this.mesh.setMatrixAt(index, matrix);
      this.mesh.setColorAt(index, color.copy(this.blues[seat.block % 2]).lerp(this.accent, lift));
    });
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.instanceColor!.needsUpdate = true;
    return moving;
  }

  private placeSeats(): void {
    TIERS.forEach((rows, tier) => {
      const total = rows.reduce((sum, radius) => sum + radius, 0);
      // Longer rows hold more seats; the last row takes what rounding leaves.
      const counts = rows.map((radius) => Math.round((radius / total) * SEATS_PER_BLOCK));
      counts[counts.length - 1] += SEATS_PER_BLOCK - counts.reduce((sum, count) => sum + count, 0);

      for (let block = 0; block < BLOCKS_PER_TIER; block++) {
        const start = (block - BLOCKS_PER_TIER / 2) * BLOCK_ANGLE + AISLE / 2;
        rows.forEach((radius, row) => {
          for (let i = 0; i < counts[row]; i++) {
            const angle = start + ((i + 0.5) / counts[row]) * (BLOCK_ANGLE - AISLE);
            this.seats.push({
              position: new Vector3(
                Math.sin(angle) * radius,
                (radius - FIRST_ROW) * RISE + tier * 0.5,
                Math.cos(angle) * radius,
              ),
              turn: angle,
              block: tier * BLOCKS_PER_TIER + block,
              delay: (radius - FIRST_ROW) * 0.08 + Math.abs(angle) * 0.4,
            });
          }
        });
      }
    });
  }

  private draw(): void {
    const { content } = this;
    const hovered = this.active >= 0;
    replaceTexture(
      this.face,
      drawnTexture(1440, 780, (context) => {
        context.direction = /[\u0600-\u06ff]/.test(content.totalLabel) ? 'rtl' : 'ltr';
        context.fillStyle = '#ffffff';
        if (hovered) {
          centredText(context, content.block, 720, 390, 170, 1240);
        } else {
          centredText(context, content.total, 720, 300, 360, 1240);
          context.fillStyle = '#c3d4f5';
          centredText(context, content.totalLabel, 720, 590, 120, 1240, undefined, 500);
        }
      }),
    );
  }
}

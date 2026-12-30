import { Box3, Group, MathUtils, Mesh, Raycaster, Vector3 } from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { Stage, StageOptions } from '../../../../shared/three/stage';
import {
  approach,
  centredText,
  decal,
  drawnTexture,
  easeOut,
  plastic,
  roundedBox,
} from '../../../../shared/three/kit';

interface KeyboardOptions extends StageOptions {
  /** One row of keys per category. The first key of a row is its main tool. */
  rows: readonly (readonly string[])[];
  dark: boolean;
  onHover: (name: string | null) => void;
}

interface Key {
  name: string;
  row: number;
  group: Group;
  cap: Mesh;
  x: number;
  z: number;
  delay: number;
  press: number;
}

const KEY_DEPTH = 1.3;
const KEY_HEIGHT = 0.62;
const GAP = 0.09;
const NARROW = 640;

/** The tech stack as a keyboard: every technology is a key that presses. */
export class KeyboardScene extends Stage {
  private readonly board = new Group();
  private readonly keys: Key[] = [];
  private readonly raycaster = new Raycaster();
  private readonly corners: Vector3[] = [];
  private readonly caseMaterial = plastic('#1c2230', { metalness: 0.35, roughness: 0.38 });

  private narrow: boolean | null = null;
  private hovered: string | null = null;
  private held: string | null = null;
  private heldRow = -1;
  private intro = 0;
  private started = false;
  private elevationTarget = 0.62;
  private elevation = 0.62;
  private yaw = 0;
  private ripple: { x: number; z: number; age: number } | null = null;

  constructor(
    canvas: HTMLCanvasElement,
    private readonly options: KeyboardOptions,
  ) {
    super(canvas, options);
    this.camera.fov = 22;
    this.scene.add(this.board);
    this.setTheme(options.dark);
    this.keyLight.position.set(-6, 11, 5);
    this.keyLight.shadow.mapSize.set(2048, 2048);
    Object.assign(this.keyLight.shadow.camera, {
      left: -9,
      right: 9,
      top: 8,
      bottom: -8,
      near: 1,
      far: 30,
    });
    if (this.reducedMotion) {
      this.intro = 10;
      this.elevation = this.elevationTarget = 0.95;
    }
    this.start();
  }

  setTheme(dark: boolean): void {
    this.caseMaterial.color.set(dark ? '#222a3a' : '#b9c2d1');
    this.invalidate();
  }

  /** How far the section has travelled through the viewport, 0 to 1. */
  setProgress(value: number): void {
    if (value > 0.12) {
      this.started = true;
    }
    if (!this.reducedMotion) {
      this.elevationTarget = MathUtils.lerp(0.45, 1.14, MathUtils.clamp(value * 1.7, 0, 1));
    }
    this.invalidate();
  }

  /** Holds a key down from outside, for the matching text label. */
  hold(name: string | null): void {
    this.held = name;
    this.invalidate();
  }

  holdRow(row: number): void {
    this.heldRow = row;
    this.invalidate();
  }

  hover(active: boolean): void {
    let name: string | null = null;
    if (active) {
      this.raycaster.setFromCamera(this.pointer, this.camera);
      const hit = this.raycaster.intersectObjects(
        this.keys.map((key) => key.cap),
        false,
      )[0];
      name = this.keys.find((key) => key.cap === hit?.object)?.name ?? null;
    } else {
      this.pointer.set(0, 0);
    }
    if (name !== this.hovered) {
      this.hovered = name;
      this.options.onHover(name);
    }
    this.invalidate();
  }

  click(): void {
    const key = this.keys.find((item) => item.name === this.hovered);
    if (key && !this.reducedMotion) {
      this.ripple = { x: key.x, z: key.z, age: 0 };
      this.invalidate();
    }
  }

  protected layout(): void {
    const narrow = this.width < NARROW;
    if (narrow !== this.narrow) {
      this.narrow = narrow;
      this.build(narrow);
    }
    this.fit();
  }

  protected update(delta: number): boolean {
    if (this.started) {
      this.intro += delta;
    }
    this.elevation = approach(this.elevation, this.elevationTarget, 5, delta);
    const yawTarget = this.reducedMotion ? 0 : this.pointer.x * 0.07;
    this.yaw = approach(this.yaw, yawTarget, 5, delta);
    this.board.rotation.y = this.yaw;
    this.fit();

    if (this.ripple) {
      this.ripple.age += delta;
      if (this.ripple.age > 1.3) {
        this.ripple = null;
      }
    }

    let moving = !!this.ripple || (this.started && this.intro < 2.4);
    for (const key of this.keys) {
      const down =
        key.name === this.hovered || key.name === this.held || key.row === this.heldRow ? 1 : 0;
      key.press = approach(key.press, down, 18, delta);
      moving ||= Math.abs(key.press - down) > 0.005;

      const drop = easeOut((this.intro - key.delay) / 0.75);
      let y = (1 - drop) * 3.4 - key.press * 0.2;
      if (this.ripple) {
        const distance = Math.hypot(key.x - this.ripple.x, key.z - this.ripple.z);
        const front = distance - this.ripple.age * 13;
        y += Math.exp(-front * front * 0.6) * Math.exp(-this.ripple.age * 2) * 0.55;
      }
      key.group.position.y = y;
      key.group.visible = drop > 0;
      key.group.rotation.x = (1 - drop) * -0.7;
    }

    return (
      moving ||
      Math.abs(this.elevation - this.elevationTarget) > 0.0008 ||
      Math.abs(this.yaw - yawTarget) > 0.0005
    );
  }

  private build(narrow: boolean): void {
    for (const child of [...this.board.children]) {
      child.traverse((object) => {
        if (object instanceof Mesh) {
          object.geometry.dispose();
          if (object.material !== this.caseMaterial) {
            object.material.map?.dispose();
            object.material.dispose();
          }
        }
      });
      this.board.remove(child);
    }
    this.keys.length = 0;

    const lines = this.options.rows.flatMap((names, row) => {
      // At most four keys side by side still read on a phone.
      const size = narrow ? Math.ceil(names.length / Math.ceil(names.length / 4)) : names.length;
      const chunks: { names: readonly string[]; row: number }[] = [];
      for (let i = 0; i < names.length; i += size) {
        chunks.push({ names: names.slice(i, i + size), row });
      }
      return chunks;
    });

    const width = narrow ? 7.2 : 15.4;
    const depth = lines.length * (KEY_DEPTH + GAP) - GAP;
    lines.forEach((line, index) => {
      const weights = line.names.map((name) => 4 + Math.min(name.length, 11));
      const total = weights.reduce((sum, weight) => sum + weight, 0);
      const usable = width - GAP * (line.names.length - 1);
      let x = -width / 2;
      line.names.forEach((name, column) => {
        const keyWidth = (weights[column] / total) * usable;
        const main = name === this.options.rows[line.row][0];
        this.addKey(
          name,
          line.row,
          x + keyWidth / 2,
          -depth / 2 + KEY_DEPTH / 2 + index * (KEY_DEPTH + GAP),
          keyWidth,
          main ? 'main' : line.row % 2 ? 'dark' : 'light',
        );
        x += keyWidth + GAP;
      });
    });

    const tray = roundedBox(width + 0.6, 0.5, depth + 0.6, 0.2, this.caseMaterial);
    tray.position.y = -0.42;
    this.board.add(tray);

    const box = new Box3(
      new Vector3(-width / 2 - 0.3, -0.67, -depth / 2 - 0.3),
      new Vector3(width / 2 + 0.3, KEY_HEIGHT - 0.1, depth / 2 + 0.3),
    );
    this.corners.length = 0;
    for (const x of [box.min.x, box.max.x]) {
      for (const y of [box.min.y, box.max.y]) {
        for (const z of [box.min.z, box.max.z]) {
          this.corners.push(new Vector3(x, y, z));
        }
      }
    }
  }

  private addKey(
    name: string,
    row: number,
    x: number,
    z: number,
    width: number,
    tone: 'main' | 'light' | 'dark',
  ): void {
    const inset = 0.13;
    const geometry = new RoundedBoxGeometry(width, KEY_HEIGHT, KEY_DEPTH, 5, 0.11);
    const position = geometry.attributes['position'];
    for (let i = 0; i < position.count; i++) {
      const rise = (position.getY(i) + KEY_HEIGHT / 2) / KEY_HEIGHT;
      position.setX(i, position.getX(i) * (1 - (inset * 2 * rise) / width));
      position.setZ(i, position.getZ(i) * (1 - (inset * 2 * rise) / KEY_DEPTH) - 0.04 * rise);
    }
    geometry.computeVertexNormals();

    const color = { main: '#1d55e0', light: '#e6e9ef', dark: '#3b4558' }[tone];
    const cap = new Mesh(geometry, plastic(color, { roughness: 0.5 }));
    cap.position.y = KEY_HEIGHT / 2 - 0.12;
    cap.castShadow = cap.receiveShadow = true;

    const faceWidth = width - inset * 2 - 0.1;
    const faceDepth = KEY_DEPTH - inset * 2 - 0.1;
    const unit = 190;
    const label = decal(
      faceWidth,
      faceDepth,
      drawnTexture(faceWidth * unit, faceDepth * unit, (context) => {
        context.fillStyle = tone === 'light' ? '#1c2230' : '#ffffff';
        const w = faceWidth * unit;
        const h = faceDepth * unit;
        const words = name.split(' ');
        const size = 58;
        context.font = `600 ${size}px Cairo, sans-serif`;
        if (words.length > 1 && context.measureText(name).width > w * 0.94) {
          const cut = Math.ceil(words.length / 2);
          centredText(context, words.slice(0, cut).join(' '), w / 2, h * 0.3, size, w * 0.94);
          centredText(context, words.slice(cut).join(' '), w / 2, h * 0.72, size, w * 0.94);
        } else {
          centredText(context, name, w / 2, h / 2, size, w * 0.94);
        }
      }),
    );
    label.rotation.x = -Math.PI / 2;
    label.position.set(0, KEY_HEIGHT - 0.12 + 0.004, -0.04);

    const group = new Group();
    group.position.set(x, 0, z);
    group.add(cap, label);
    this.board.add(group);
    this.keys.push({
      name,
      row,
      group,
      cap,
      x,
      z,
      delay: 0.05 + Math.hypot(x, z) * 0.09,
      press: 0,
    });
  }

  /** Pulls the camera back along its angle until the whole board fits. */
  private fit(): void {
    const { camera } = this;
    const direction = new Vector3(0, Math.sin(this.elevation), Math.cos(this.elevation));
    const half = Math.tan(MathUtils.degToRad(camera.fov / 2));
    const target = new Vector3();
    let distance = 30;
    const point = new Vector3();
    for (let pass = 0; pass < 4; pass++) {
      camera.position.copy(target).addScaledVector(direction, distance);
      camera.lookAt(target);
      camera.updateMatrixWorld(true);
      camera.updateProjectionMatrix();
      let [left, right, bottom, top] = [Infinity, -Infinity, Infinity, -Infinity];
      for (const corner of this.corners) {
        point.copy(corner).project(camera);
        left = Math.min(left, point.x);
        right = Math.max(right, point.x);
        bottom = Math.min(bottom, point.y);
        top = Math.max(top, point.y);
      }
      const shift = new Vector3(0, ((bottom + top) / 2) * half * distance, 0);
      target.add(shift.applyQuaternion(camera.quaternion));
      distance *= Math.max((right - left) / 2, (top - bottom) / 2) / 0.95;
    }
    camera.position.copy(target).addScaledVector(direction, distance);
    camera.lookAt(target);
    camera.updateMatrixWorld(true);
  }
}

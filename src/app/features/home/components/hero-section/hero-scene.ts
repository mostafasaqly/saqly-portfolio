import {
  BoxGeometry,
  CylinderGeometry,
  Group,
  Material,
  MathUtils,
  Mesh,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  Object3D,
  Raycaster,
  SRGBColorSpace,
  TextureLoader,
  Vector3,
} from 'three';
import { Stage, StageOptions } from '../../../../shared/three/stage';
import {
  FONT,
  MONO,
  approach,
  centredText,
  clamp01,
  decal,
  drawnTexture,
  easeOut,
  plastic,
  replaceTexture,
  roundedBox,
  smooth,
} from '../../../../shared/three/kit';

export interface HeroCodeLine {
  key: string;
  value: string;
}

export interface HeroSceneContent {
  windowTitle: string;
  name: string;
  lines: HeroCodeLine[];
  arabic: boolean;
}

interface HeroSceneOptions extends StageOptions {
  content: HeroSceneContent;
  dark: boolean;
  photoUrl: string;
  onToggleLanguage: () => void;
}

interface Piece {
  object: Object3D;
  home: Vector3;
  from: Vector3;
  turn: number;
  delay: number;
}

/** Front to back, in the order the captions name them. */
const LAYERS = ['ui', 'logic', 'base'] as const;
type LayerName = (typeof LAYERS)[number];

const WINDOW = { width: 5, height: 3.6, bar: 0.42 };
const REST_DEPTH: Record<LayerName, number> = { ui: 0.52, logic: 0, base: -0.5 };
const OPEN_DEPTH: Record<LayerName, number> = { ui: 2.5, logic: 0, base: -2.5 };
const INTRO_SECONDS = 2.1;

/**
 * The engineer.ts window as a physical object. It is assembled on load and,
 * as the page scrolls, comes apart into interface, logic and architecture.
 */
export class HeroScene extends Stage {
  private readonly product = new Group();
  private readonly layers: Record<LayerName, Group> = {
    ui: new Group(),
    logic: new Group(),
    base: new Group(),
  };
  private readonly pieces: Piece[] = [];
  private readonly bars: { mesh: Mesh; height: number }[] = [];
  private readonly rods: { mesh: Mesh; to: LayerName; from: LayerName }[] = [];
  private readonly brightness: Record<LayerName, number> = { ui: 1, logic: 1, base: 1 };
  private readonly raycaster = new Raycaster();
  private readonly projected = new Vector3();

  private readonly slab = plastic('#1a2130', { roughness: 0.5 });
  private readonly slabBar = plastic('#2a3345', { roughness: 0.5 });
  private readonly foundation = plastic('#2a3345', { roughness: 0.55 });

  private codeFace!: Mesh;
  private titleFace!: Mesh;
  private nameFace!: Mesh;
  private toggle!: Group;
  private knob!: Group;
  private knobFace!: Mesh;

  private content: HeroSceneContent;
  private dark: boolean;
  private side = 1;
  private intro = 0;
  private open = 0;
  private openTarget = 0;
  private activeLayer = -1;
  private yaw = 0;
  private pitch = 0;
  private knobX = 0;

  constructor(
    canvas: HTMLCanvasElement,
    private readonly options: HeroSceneOptions,
  ) {
    super(canvas, options);
    this.content = options.content;
    this.dark = options.dark;
    this.side = this.content.arabic ? -1 : 1;
    this.intro = this.reducedMotion ? INTRO_SECONDS : 0;

    this.scene.add(this.product);
    this.product.add(...LAYERS.map((name) => this.layers[name]));

    this.buildLogic();
    this.buildInterface();
    this.buildFoundation();
    this.buildRods();
    this.applyTheme();
    this.applyContent();

    this.yaw = this.restYaw();
    this.pitch = 0.14;
    this.knobX = this.knobTarget();

    this.keyLight.position.set(-3.5, 6.5, 8);
    this.keyLight.shadow.mapSize.set(2048, 2048);
    Object.assign(this.keyLight.shadow.camera, {
      left: -5,
      right: 5,
      top: 5,
      bottom: -5,
      near: 1,
      far: 22,
    });

    this.start();
  }

  /** 0 is assembled, 1 is fully apart. */
  setOpen(value: number): void {
    this.openTarget = clamp01(value);
    this.invalidate();
  }

  /** The layer the captions are talking about, or -1 for none. */
  setActiveLayer(index: number): void {
    this.activeLayer = index;
    this.invalidate();
  }

  setTheme(dark: boolean): void {
    this.dark = dark;
    this.applyTheme();
    this.applyContent();
    this.invalidate();
  }

  setContent(content: HeroSceneContent): void {
    this.content = content;
    this.side = content.arabic ? -1 : 1;
    this.applyContent();
    this.layout();
    this.camera.updateProjectionMatrix();
    this.invalidate();
  }

  /** Where the caption line should end, in canvas pixels. */
  anchor(index: number): { x: number; y: number } {
    const name = LAYERS[index];
    // A spot on the side of the text that the layers in front do not cover.
    const spots: Record<LayerName, [number, number]> = {
      ui: [2.05 - this.side * 0.71, 0.95],
      logic: [-this.side * 2.5, 1.3],
      base: [-this.side * 2.6, 1.86],
    };
    this.projected.set(...spots[name], 0);
    this.layers[name].localToWorld(this.projected).project(this.camera);
    return {
      x: ((this.projected.x + 1) / 2) * this.width,
      y: ((1 - this.projected.y) / 2) * this.height,
    };
  }

  isOverToggle(): boolean {
    this.raycaster.setFromCamera(this.pointer, this.camera);
    return this.raycaster.intersectObject(this.toggle, true).length > 0;
  }

  click(): void {
    if (this.isOverToggle()) {
      this.options.onToggleLanguage();
    }
  }

  protected layout(): void {
    const aspect = this.width / this.height;
    const beside = this.width >= 1024;
    const halfFov = Math.tan(MathUtils.degToRad(this.camera.fov / 2));

    // Room for the object, as a share of the canvas.
    const widthShare = beside ? 0.48 : 0.94;
    const heightShare = beside ? 0.8 : 0.92;
    const visibleHeight = Math.max(5.7 / (widthShare * aspect), 4.9 / heightShare);
    this.camera.position.set(0, 0, visibleHeight / 2 / halfFov);
    this.camera.lookAt(0, 0, 0);

    // Shift the frame, not the object, so its perspective stays centred.
    const shift = beside ? -this.side * this.width * 0.235 : 0;
    this.camera.setViewOffset(this.width, this.height, shift, 0, this.width, this.height);
  }

  protected update(delta: number): boolean {
    this.intro = Math.min(INTRO_SECONDS, this.intro + delta);
    this.open = this.reducedMotion
      ? this.openTarget
      : approach(this.open, this.openTarget, 7, delta);
    const open = this.open;

    for (const piece of this.pieces) {
      const t = easeOut((this.intro - piece.delay) / 1.1);
      piece.object.position.lerpVectors(piece.from, piece.home, t);
      piece.object.rotation.set((1 - t) * piece.turn, (1 - t) * piece.turn * 0.6, 0);
      piece.object.scale.setScalar(Math.max(0.001, easeOut((this.intro - piece.delay) / 0.5)));
    }
    this.bars.forEach(({ mesh, height }, index) => {
      const t = Math.max(0.02, easeOut((this.intro - 1.15 - index * 0.06) / 0.8));
      mesh.scale.y = t;
      mesh.position.y = -0.42 + (height * t) / 2;
    });

    for (const name of LAYERS) {
      this.layers[name].position.z = MathUtils.lerp(REST_DEPTH[name], OPEN_DEPTH[name], open);
    }
    for (const { mesh, from, to } of this.rods) {
      const start = this.layers[from].position.z;
      const end = this.layers[to].position.z;
      mesh.position.z = (start + end) / 2;
      mesh.scale.y = Math.max(0.001, end - start);
      mesh.visible = open > 0.02;
    }

    const lean = this.reducedMotion ? 0 : 1 - open * 0.6;
    const yawTarget =
      MathUtils.lerp(this.restYaw(), -this.side * 0.92, open) + this.pointer.x * 0.16 * lean;
    const pitchTarget = MathUtils.lerp(0.14, 0.36, open) - this.pointer.y * 0.1 * lean;
    this.yaw = approach(this.yaw, yawTarget, 6, delta);
    this.pitch = approach(this.pitch, pitchTarget, 6, delta);
    this.product.rotation.set(this.pitch, this.yaw, 0);
    this.product.scale.setScalar(MathUtils.lerp(1, 0.78, open));

    let settling = false;
    LAYERS.forEach((name, index) => {
      const dimmed = this.activeLayer >= 0 && this.activeLayer !== index;
      const target = dimmed ? (this.dark ? 0.34 : 0.62) : 1;
      const next = approach(this.brightness[name], target, 8, delta);
      settling ||= Math.abs(next - target) > 0.004;
      this.brightness[name] = next;
      this.shade(name, next);
    });

    this.knobX = approach(this.knobX, this.knobTarget(), 12, delta);
    this.knob.position.x = this.knobX;

    return (
      settling ||
      this.intro < INTRO_SECONDS ||
      Math.abs(this.open - this.openTarget) > 0.0005 ||
      Math.abs(this.yaw - yawTarget) > 0.0005 ||
      Math.abs(this.pitch - pitchTarget) > 0.0005 ||
      Math.abs(this.knobX - this.knobTarget()) > 0.001
    );
  }

  private restYaw(): number {
    return -this.side * 0.4;
  }

  private knobTarget(): number {
    return this.content.arabic ? 0.32 : -0.32;
  }

  private add(
    layer: LayerName,
    object: Object3D,
    [x, y, z]: [number, number, number],
    delay: number,
    from: [number, number, number] = [0, 1.2, 3.2],
    turn = 0.9,
  ): void {
    object.position.set(x, y, z);
    this.layers[layer].add(object);
    this.pieces.push({
      object,
      home: new Vector3(x, y, z),
      from: new Vector3(x + from[0], y + from[1], z + from[2]),
      turn,
      delay,
    });
  }

  private buildLogic(): void {
    const { width, height, bar } = WINDOW;
    const frame = new Group();
    const body = roundedBox(width, height, 0.18, 0.09, this.slab);
    const strip = roundedBox(width - 0.14, bar - 0.1, 0.08, 0.04, this.slabBar);
    strip.position.set(0, height / 2 - bar / 2 - 0.02, 0.09);
    frame.add(body, strip);

    ['#f59e0b', '#8b95a8', '#8b95a8'].forEach((color, index) => {
      const dot = new Mesh(new CylinderGeometry(0.055, 0.055, 0.05, 32), plastic(color));
      dot.rotation.x = Math.PI / 2;
      dot.position.set(-width / 2 + 0.3 + index * 0.19, strip.position.y, 0.14);
      frame.add(dot);
    });

    this.titleFace = decal(1.4, 0.28, drawnTexture(1, 1, () => {}));
    this.titleFace.position.set(0, strip.position.y, 0.135);
    this.codeFace = decal(width, height - bar, drawnTexture(1, 1, () => {}));
    this.codeFace.position.set(0, -bar / 2, 0.094);
    frame.add(this.titleFace, this.codeFace);

    this.add('logic', frame, [0, 0, 0], 0.15, [0, -1.4, -1], -0.7);
  }

  private buildInterface(): void {
    const white = () => plastic('#e6e9ef');

    // Profile card
    const card = new Group();
    card.add(roundedBox(1.42, 1.72, 0.13, 0.08, white()));
    const photo = new TextureLoader().load(this.options.photoUrl, () => this.invalidate());
    photo.colorSpace = SRGBColorSpace;
    photo.anisotropy = 8;
    photo.repeat.set(0.6, 0.6);
    photo.offset.set(0.26, 0.4);
    const portrait = decal(1.22, 1.22, photo);
    portrait.position.set(0, 0.15, 0.07);
    this.nameFace = decal(1.22, 0.3, drawnTexture(1, 1, () => {}));
    this.nameFace.position.set(0, -0.65, 0.07);
    card.add(portrait, this.nameFace);
    this.add('ui', card, [2.05, 0.95, 0], 0.55);

    // Chart
    const chart = new Group();
    chart.add(roundedBox(1.95, 1.2, 0.13, 0.08, white()));
    [0.34, 0.52, 0.44, 0.66, 0.58, 0.84].forEach((height, index) => {
      const color = index === 5 ? '#1d55e0' : '#3b4558';
      const mesh = roundedBox(0.19, height, 0.3, 0.035, plastic(color));
      mesh.position.set(-0.7 + index * 0.28, 0, 0.16);
      chart.add(mesh);
      this.bars.push({ mesh, height });
    });
    this.add('ui', chart, [1.72, -1.6, 0.08], 0.75, [0.6, -1.4, 3]);

    // Language switch
    this.toggle = new Group();
    this.toggle.add(roundedBox(1.36, 0.66, 0.2, 0.1, plastic('#1d55e0', { clearcoat: 0.7 })));
    const track = decal(
      1.36,
      0.66,
      drawnTexture(544, 264, (context) => {
        context.fillStyle = '#ffffff';
        centredText(context, 'EN', 144, 132, 96, 180);
        centredText(context, 'ع', 400, 132, 120, 180);
      }),
    );
    track.position.z = 0.104;
    this.knob = new Group();
    this.knob.add(roundedBox(0.56, 0.5, 0.2, 0.08, white()));
    this.knobFace = decal(0.5, 0.5, drawnTexture(1, 1, () => {}));
    this.knobFace.position.z = 0.104;
    this.knob.add(this.knobFace);
    this.knob.position.z = 0.16;
    this.toggle.add(track, this.knob);
    this.add('ui', this.toggle, [-1.75, -1.72, 0.05], 0.95, [-0.8, -1.2, 3]);

    // Braces key
    const key = new Group();
    key.add(roundedBox(0.68, 0.68, 0.34, 0.1, plastic('#ee8a06', { clearcoat: 0.5 })));
    const braces = decal(
      0.6,
      0.6,
      drawnTexture(256, 256, (context) => {
        context.fillStyle = '#1c2230';
        centredText(context, '{ }', 128, 128, 130, 200, MONO, 700);
      }),
    );
    braces.position.z = 0.174;
    key.add(braces);
    this.add('ui', key, [-0.45, -1.72, 0.1], 1.05, [-0.2, -1.4, 3]);
  }

  /** The folders this site is built from, wired to the app. */
  private buildFoundation(): void {
    const plate = roundedBox(5.3, 3.9, 0.22, 0.1, this.foundation);
    this.add('base', plate, [0, 0, 0], 0, [0, -1.2, -2], -0.5);

    const metal = new MeshStandardMaterial({ color: '#c9d0dc', metalness: 1, roughness: 0.28 });
    const board = new Group();
    for (const [x, y, w, h] of [
      [0, 0.98, 3, 0.07],
      [0, -0.98, 3, 0.07],
      [0, 0, 0.07, 1.96],
    ]) {
      const wire = new Mesh(new BoxGeometry(w, h, 0.05), metal);
      wire.position.set(x, y, 0.02);
      wire.receiveShadow = true;
      board.add(wire);
    }

    const block = (label: string, x: number, y: number, w: number, main = false) => {
      const module = new Group();
      module.add(roundedBox(w, 0.86, 0.34, 0.09, plastic(main ? '#1d55e0' : '#e6e9ef')));
      const face = decal(
        w,
        0.86,
        drawnTexture(w * 220, 0.86 * 220, (context) => {
          context.fillStyle = main ? '#ffffff' : '#1c2230';
          centredText(context, label, w * 110, 0.43 * 220, 62, w * 190, MONO, 600);
        }),
      );
      face.position.z = 0.174;
      module.add(face);
      module.position.set(x, y, 0.16);
      board.add(module);
    };
    block('core', -1.55, 0.98, 1.6);
    block('shared', 1.55, 0.98, 1.6);
    block('layout', -1.55, -0.98, 1.6);
    block('features', 1.55, -0.98, 1.6);
    block('app', 0, 0, 1.2, true);
    this.add('base', board, [0, 0, 0.1], 0.1, [0, -1.2, -2], -0.5);
  }

  /** Alignment pins that show how the layers fit once they come apart. */
  private buildRods(): void {
    const metal = new MeshStandardMaterial({ color: '#aab4c6', metalness: 1, roughness: 0.35 });
    const rod = (x: number, y: number, from: LayerName, to: LayerName) => {
      const mesh = new Mesh(new CylinderGeometry(0.016, 0.016, 1, 12), metal);
      mesh.rotation.x = Math.PI / 2;
      mesh.position.set(x, y, 0);
      this.product.add(mesh);
      this.rods.push({ mesh, from, to });
    };
    for (const x of [-2.32, 2.32]) {
      for (const y of [-1.62, 1.62]) {
        rod(x, y, 'base', 'logic');
      }
    }
    rod(2.05, 0.95, 'logic', 'ui');
    rod(1.72, -1.6, 'logic', 'ui');
    rod(-1.75, -1.6, 'logic', 'ui');
    rod(-0.45, -1.6, 'logic', 'ui');
  }

  private applyTheme(): void {
    const set = (material: MeshPhysicalMaterial, color: string) => {
      material.color.set(color);
      material.userData['base'] = material.color.clone();
    };
    this.scene.environmentIntensity = this.dark ? 0.45 : 0.72;
    set(this.slab, this.dark ? '#1a2130' : '#ffffff');
    set(this.slabBar, this.dark ? '#2d374a' : '#d3dbe8');
    set(this.foundation, this.dark ? '#2d374a' : '#aeb8c9');
  }

  private applyContent(): void {
    const { content, dark } = this;
    const { width, height, bar } = WINDOW;
    const unit = 320;

    replaceTexture(
      this.codeFace,
      drawnTexture(width * unit, (height - bar) * unit, (context) => {
        const size = 0.142 * unit;
        const leading = 0.315 * unit;
        const colors = dark
          ? { keyword: '#7aa7ff', name: '#eef2f9', key: '#7dd3fc', value: '#fbbf24', punctuation: '#8b97ab' }
          : { keyword: '#1d4ed8', name: '#0f172a', key: '#0369a1', value: '#a34b04', punctuation: '#5b6679' };
        context.textBaseline = 'middle';
        context.textAlign = 'left';

        let x = 0;
        let y = 0.36 * unit;
        const write = (text: string, color: string, font = MONO, weight = 500) => {
          context.font = `${weight} ${size}px ${font}`;
          context.direction = font === FONT ? 'rtl' : 'ltr';
          context.fillStyle = color;
          context.fillText(text, x, y);
          x += context.measureText(text).width;
        };
        const start = 0.36 * unit;

        x = start;
        write('const ', colors.keyword, MONO, 700);
        write('engineer ', colors.name, MONO, 700);
        write('= {', colors.punctuation);
        for (const line of content.lines) {
          y += leading;
          x = start + size * 1.2;
          write(`${line.key}: `, colors.key);
          write(`'`, colors.value);
          const arabic = /[\u0600-\u06ff]/.test(line.value);
          write(line.value, colors.value, arabic ? FONT : MONO);
          write(`'`, colors.value);
          write(',', colors.punctuation);
        }
        y += leading;
        x = start;
        write('};', colors.punctuation);
      }),
    );

    replaceTexture(
      this.titleFace,
      drawnTexture(448, 90, (context) => {
        context.fillStyle = dark ? '#c3ccdb' : '#334155';
        centredText(context, content.windowTitle, 224, 45, 42, 430, MONO, 500);
      }),
    );
    replaceTexture(
      this.nameFace,
      drawnTexture(488, 120, (context) => {
        context.fillStyle = '#1c2230';
        centredText(context, content.name, 244, 60, 60, 470);
      }),
    );
    replaceTexture(
      this.knobFace,
      drawnTexture(200, 200, (context) => {
        context.fillStyle = '#1c2230';
        centredText(context, content.arabic ? 'ع' : 'EN', 100, 100, content.arabic ? 120 : 96, 170);
      }),
    );
  }

  private shade(layer: LayerName, value: number): void {
    this.layers[layer].traverse((object) => {
      if (!(object instanceof Mesh)) {
        return;
      }
      const material = object.material as Material & {
        color: MeshPhysicalMaterial['color'];
        envMapIntensity: number;
      };
      material.userData['base'] ??= material.color.clone();
      material.color.copy(material.userData['base']).multiplyScalar(value);
    });
  }
}

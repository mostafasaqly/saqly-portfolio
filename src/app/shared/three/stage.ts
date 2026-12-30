import {
  ACESFilmicToneMapping,
  DirectionalLight,
  Material,
  Mesh,
  PCFShadowMap,
  PerspectiveCamera,
  PMREMGenerator,
  Scene,
  Texture,
  Vector2,
  WebGLRenderer,
} from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

export interface StageOptions {
  reducedMotion: boolean;
  /** Runs after every drawn frame, so DOM overlays can follow the scene. */
  onFrame?: () => void;
}

/**
 * Renderer, light and frame loop shared by the page's WebGL scenes.
 *
 * Frames are drawn on demand: `update` returns whether anything is still
 * moving, and the loop stops when nothing is or when the canvas is off screen.
 */
export abstract class Stage {
  protected readonly scene = new Scene();
  protected readonly camera = new PerspectiveCamera(26, 1, 0.1, 100);
  protected readonly renderer: WebGLRenderer;
  protected readonly keyLight = new DirectionalLight('#fff4e6', 2.5);
  protected readonly pointer = new Vector2();
  protected readonly reducedMotion: boolean;

  protected width = 0;
  protected height = 0;

  private readonly onFrame?: () => void;
  private readonly resizeObserver: ResizeObserver;
  private readonly visibilityObserver: IntersectionObserver;
  private frame = 0;
  private lastTime = 0;
  private visible = false;
  private disposed = false;

  constructor(
    protected readonly canvas: HTMLCanvasElement,
    options: StageOptions,
  ) {
    this.reducedMotion = options.reducedMotion;
    this.onFrame = options.onFrame;

    this.renderer = new WebGLRenderer({
      canvas,
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
    });
    this.renderer.toneMapping = ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.95;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;

    const pmrem = new PMREMGenerator(this.renderer);
    const room = new RoomEnvironment();
    this.scene.environment = pmrem.fromScene(room, 0.03).texture;
    this.scene.environmentIntensity = 0.45;
    room.dispose();
    pmrem.dispose();

    this.keyLight.castShadow = true;
    this.keyLight.shadow.radius = 4;
    this.keyLight.shadow.normalBias = 0.02;
    const rim = new DirectionalLight('#7fa6ff', 2);
    rim.position.set(6, 2, -4);
    this.scene.add(this.keyLight, rim);

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.visibilityObserver = new IntersectionObserver(([entry]) => {
      this.visible = entry.isIntersecting;
      this.invalidate();
    });
  }

  /** Call at the end of the subclass constructor, once the scene is built. */
  protected start(): void {
    this.resize();
    this.resizeObserver.observe(this.canvas);
    this.visibilityObserver.observe(this.canvas);
  }

  protected abstract update(delta: number): boolean;
  protected abstract layout(): void;

  invalidate(): void {
    if (this.frame || this.disposed || !this.visible) {
      return;
    }
    this.frame = requestAnimationFrame((time) => this.tick(time));
  }

  /** Pointer position in the page, in client pixels. */
  setPointer(clientX: number, clientY: number): void {
    const rect = this.canvas.getBoundingClientRect();
    this.pointer.set(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      1 - ((clientY - rect.top) / rect.height) * 2,
    );
    this.invalidate();
  }

  dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frame);
    this.resizeObserver.disconnect();
    this.visibilityObserver.disconnect();
    this.scene.traverse((object) => {
      if (!(object instanceof Mesh)) {
        return;
      }
      object.geometry.dispose();
      for (const material of [object.material].flat() as (Material & { map?: Texture | null })[]) {
        material.map?.dispose();
        material.dispose();
      }
    });
    this.scene.environment?.dispose();
    this.renderer.dispose();
  }

  private tick(time: number): void {
    this.frame = 0;
    // A long gap means the loop was asleep, so it counts as one frame.
    const gap = (time - this.lastTime) / 1000;
    const delta = gap > 0.1 ? 1 / 60 : gap;
    this.lastTime = time;

    const moving = this.update(delta);
    this.renderer.render(this.scene, this.camera);
    this.onFrame?.();

    if (moving) {
      this.invalidate();
    }
  }

  private resize(): void {
    const { clientWidth, clientHeight } = this.canvas;
    if (!clientWidth || !clientHeight) {
      return;
    }
    this.width = clientWidth;
    this.height = clientHeight;
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, clientWidth < 768 ? 1.75 : 2));
    this.renderer.setSize(clientWidth, clientHeight, false);
    this.camera.aspect = clientWidth / clientHeight;
    this.layout();
    this.camera.updateProjectionMatrix();
    this.invalidate();
  }
}

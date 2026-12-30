import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  computed,
  effect,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { ThemeService } from '../../../../core/services/theme.service';
import { TranslationService } from '../../../../core/services/translation.service';
import { TPipe } from '../../../../shared/pipes/t.pipe';
import { supportsWebGL } from '../../../../shared/three/webgl-support';
import type { HeroScene, HeroSceneContent } from './hero-scene';

const CODE_KEYS = ['name', 'role', 'focus', 'workExperience', 'expertise', 'architecture'] as const;

/** Scroll position inside the pinned hero at which each layer is explained. */
const LAYER_STARTS = [0.32, 0.54, 0.76];

@Component({
  selector: 'app-hero-section',
  standalone: true,
  imports: [TPipe],
  templateUrl: './hero-section.component.html',
  styleUrl: './hero-section.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HeroSectionComponent {
  private readonly translationService = inject(TranslationService);
  private readonly themeService = inject(ThemeService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly destroyRef = inject(DestroyRef);

  private readonly canvas = viewChild<ElementRef<HTMLCanvasElement>>('canvas');
  private readonly stage = viewChild.required<ElementRef<HTMLElement>>('stage');
  private readonly captions = viewChild.required<ElementRef<HTMLElement>>('captions');
  private readonly leader = viewChild.required<ElementRef<SVGLineElement>>('leader');
  private readonly leaderEnd = viewChild.required<ElementRef<SVGCircleElement>>('leaderEnd');

  readonly currentDir = this.translationService.dir;
  readonly webgl = supportsWebGL();
  readonly ready = signal(false);
  readonly activeLayer = signal(-1);

  private readonly reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  private readonly roomy = matchMedia('(min-width: 1024px) and (min-height: 600px)');
  private readonly isRoomy = signal(this.roomy.matches);
  /** The object stands next to the text instead of below it. */
  readonly beside = computed(() => this.webgl && this.isRoomy());
  /** The hero stays on screen while scrolling takes the object apart. */
  readonly pinned = computed(() => this.beside() && !this.reducedMotion);

  /** In the order the layers come apart: interface, logic, architecture. */
  readonly highlights = [
    'hero.highlight.scalableUi',
    'hero.highlight.modernFrontend',
    'hero.highlight.cleanArchitecture',
  ];

  readonly codeLines = computed(() =>
    CODE_KEYS.map((key) => ({ key, value: this.translationService.t(`hero.code.${key}`) })),
  );

  readonly sceneLabel = computed(() =>
    this.codeLines()
      .map((line) => line.value)
      .join(' · '),
  );

  private readonly content = computed<HeroSceneContent>(() => ({
    windowTitle: this.translationService.t('hero.code.windowTitle'),
    name: this.translationService.t('hero.code.name'),
    lines: this.codeLines(),
    arabic: this.translationService.isArabic(),
  }));

  private readonly scene = signal<HeroScene | null>(null);

  constructor() {
    afterNextRender(() => {
      this.listen();
      void this.loadScene();
    });

    effect(() => this.scene()?.setTheme(this.themeService.isDark()));
    effect(() => {
      const content = this.content();
      const scene = this.scene();
      if (scene && this.hasTranslations()) {
        scene.setContent(content);
      }
    });
    effect(() => {
      const index = this.activeLayer();
      this.scene()?.setActiveLayer(index);
    });
  }

  private hasTranslations(): boolean {
    return Object.keys(this.translationService.translations()).length > 0;
  }

  private listen(): void {
    const abort = new AbortController();
    const { signal } = abort;
    this.destroyRef.onDestroy(() => abort.abort());

    const onScroll = () => this.onScroll();
    addEventListener('scroll', onScroll, { passive: true, signal });
    addEventListener('resize', onScroll, { passive: true, signal });
    this.roomy.addEventListener(
      'change',
      () => {
        this.isRoomy.set(this.roomy.matches);
        requestAnimationFrame(onScroll);
      },
      { signal },
    );

    const stage = this.stage().nativeElement;
    stage.addEventListener(
      'pointermove',
      (event) => {
        const scene = this.scene();
        if (!scene || event.pointerType === 'touch') {
          return;
        }
        scene.setPointer(event.clientX, event.clientY);
        const onCanvas = event.target === this.canvas()?.nativeElement;
        stage.style.cursor = onCanvas && scene.isOverToggle() ? 'pointer' : '';
      },
      { passive: true, signal },
    );
    this.canvas()?.nativeElement.addEventListener(
      'click',
      (event) => {
        this.scene()?.setPointer(event.clientX, event.clientY);
        this.scene()?.click();
      },
      { signal },
    );
    onScroll();
  }

  private async loadScene(): Promise<void> {
    const canvas = this.canvas()?.nativeElement;
    if (!canvas) {
      return;
    }

    const [{ HeroScene }] = await Promise.all([
      import('./hero-scene'),
      // The labels are drawn into textures, so their font has to be there first.
      document.fonts.load('600 48px Cairo', 'ENع').catch(() => []),
    ]);
    if (this.destroyRef.destroyed) {
      return;
    }

    const scene = new HeroScene(canvas, {
      content: this.content(),
      dark: this.themeService.isDark(),
      reducedMotion: this.reducedMotion,
      photoUrl: 'assets/images/profile/mostafa-saqly.jpg',
      onToggleLanguage: () => this.translationService.toggleLanguage(),
      onFrame: () => this.placeLeader(),
    });
    this.destroyRef.onDestroy(() => scene.dispose());
    this.scene.set(scene);
    this.ready.set(true);
    this.onScroll();
  }

  private onScroll(): void {
    const stage = this.stage().nativeElement;

    if (!this.pinned()) {
      this.activeLayer.set(-1);
      stage.style.removeProperty('--intro');
      stage.classList.remove('hero__stage--opened');
      const canvas = this.canvas()?.nativeElement.getBoundingClientRect();
      if (canvas && !this.reducedMotion) {
        // Comes apart a little as it crosses the middle of the screen.
        const centre = (canvas.top + canvas.height / 2) / innerHeight;
        this.scene()?.setOpen(Math.min(0.55, Math.max(0, (0.55 - centre) * 1.1)));
      }
      return;
    }

    const travel = Math.max(1, this.host.nativeElement.offsetHeight - stage.offsetHeight);
    const progress = Math.min(1, Math.max(0, stage.offsetTop / travel));
    const intro = Math.min(1, Math.max(0, (progress - 0.06) / 0.16));
    stage.style.setProperty('--intro', String(intro));
    stage.classList.toggle('hero__stage--opened', intro > 0.65);
    this.scene()?.setOpen((progress - 0.06) / 0.34);
    this.activeLayer.set(LAYER_STARTS.filter((start) => progress >= start).length - 1);
  }

  /** Draws the line from the current caption to its layer in the scene. */
  private placeLeader(): void {
    const scene = this.scene();
    const index = this.activeLayer();
    const line = this.leader().nativeElement;
    const end = this.leaderEnd().nativeElement;
    const visible = !!scene && index >= 0;
    line.parentElement!.style.opacity = visible ? '1' : '0';
    if (!visible) {
      return;
    }

    const caption = this.captions().nativeElement.children[index].getBoundingClientRect();
    const stage = this.stage().nativeElement.getBoundingClientRect();
    const start = this.translationService.isArabic() ? caption.left - 16 : caption.right + 16;
    const anchor = scene.anchor(index);
    line.setAttribute('x1', String(start - stage.left));
    line.setAttribute('y1', String(caption.top + caption.height / 2 - stage.top));
    line.setAttribute('x2', String(anchor.x));
    line.setAttribute('y2', String(anchor.y));
    end.setAttribute('cx', String(anchor.x));
    end.setAttribute('cy', String(anchor.y));
  }
}

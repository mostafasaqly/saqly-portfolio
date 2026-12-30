import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  effect,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { SectionContainerComponent } from '../../../../shared/components/section-container/section-container.component';
import { SectionHeadingComponent } from '../../../../shared/components/section-heading/section-heading.component';
import { ThemeService } from '../../../../core/services/theme.service';
import { TranslationService } from '../../../../core/services/translation.service';
import { TPipe } from '../../../../shared/pipes/t.pipe';
import { supportsWebGL } from '../../../../shared/three/webgl-support';
import type { KeyboardScene } from './keyboard-scene';

interface TechCategory {
  title: string;
  summary: string;
  /** The first item is the main tool of the category: its key is blue. */
  items: string[];
}

@Component({
  selector: 'app-tech-stack-section',
  standalone: true,
  imports: [SectionContainerComponent, SectionHeadingComponent, TPipe],
  templateUrl: './tech-stack-section.component.html',
  styleUrl: './tech-stack-section.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TechStackSectionComponent {
  private readonly translationService = inject(TranslationService);
  private readonly themeService = inject(ThemeService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly canvas = viewChild<ElementRef<HTMLCanvasElement>>('canvas');

  readonly dir = this.translationService.dir;
  readonly webgl = supportsWebGL();
  readonly scene = signal<KeyboardScene | null>(null);
  readonly hovered = signal<string | null>(null);

  readonly techCategories: TechCategory[] = [
    {
      title: 'tech.categories.frontend',
      summary: 'tech.stats.angular',
      items: [
        'Angular',
        'React',
        'Vue',
        'TypeScript',
        'JavaScript',
        'HTML5',
        'SCSS',
        'RxJS',
        'Signals',
      ],
    },
    {
      title: 'tech.categories.mobile',
      summary: 'tech.stats.ionic',
      items: ['Ionic', 'Capacitor', 'Responsive Design', 'Mobile-first UI', 'RTL / LTR'],
    },
    {
      title: 'tech.categories.backend',
      summary: 'tech.stats.backend',
      items: ['NestJS', 'PostgreSQL', 'REST APIs', 'Auth & Validation', 'Database Design'],
    },
    {
      title: 'tech.categories.design',
      summary: 'tech.stats.design',
      items: ['Figma', 'UI/UX Design', 'Design Systems', 'Wireframing', 'User Flows'],
    },
    {
      title: 'tech.categories.desktopDevops',
      summary: 'tech.stats.desktopDevops',
      items: ['Electron', 'Docker', 'GitHub Actions'],
    },
  ];

  constructor() {
    afterNextRender(() => this.loadWhenNear());
    effect(() => this.scene()?.setTheme(this.themeService.isDark()));
  }

  private loadWhenNear(): void {
    const canvas = this.canvas()?.nativeElement;
    if (!canvas) {
      return;
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          observer.disconnect();
          void this.load(canvas);
        }
      },
      { rootMargin: '1200px 0px' },
    );
    observer.observe(canvas);
    this.destroyRef.onDestroy(() => observer.disconnect());
  }

  private async load(canvas: HTMLCanvasElement): Promise<void> {
    const [{ KeyboardScene }] = await Promise.all([
      import('./keyboard-scene'),
      document.fonts.load('600 48px Cairo', 'Angular').catch(() => []),
    ]);
    if (this.destroyRef.destroyed) {
      return;
    }

    const scene = new KeyboardScene(canvas, {
      rows: this.techCategories.map((category) => category.items),
      dark: this.themeService.isDark(),
      reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
      onHover: (name) => this.hovered.set(name),
    });
    const abort = new AbortController();
    this.destroyRef.onDestroy(() => {
      abort.abort();
      scene.dispose();
    });

    const options = { passive: true, signal: abort.signal };
    const onScroll = () => {
      const rect = canvas.getBoundingClientRect();
      scene.setProgress((innerHeight - rect.top) / (innerHeight + rect.height));
    };
    addEventListener('scroll', onScroll, options);
    canvas.addEventListener(
      'pointermove',
      (event) => {
        scene.setPointer(event.clientX, event.clientY);
        scene.hover(true);
      },
      options,
    );
    canvas.addEventListener('pointerleave', () => scene.hover(false), options);
    canvas.addEventListener(
      'click',
      (event) => {
        scene.setPointer(event.clientX, event.clientY);
        scene.hover(true);
        scene.click();
      },
      options,
    );
    onScroll();
    this.scene.set(scene);
  }
}

import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { SectionContainerComponent } from '../../../../shared/components/section-container/section-container.component';
import { SectionHeadingComponent } from '../../../../shared/components/section-heading/section-heading.component';
import { PORTFOLIO_CONFIG } from '../../../../core/config/portfolio.config';
import { TranslationService } from '../../../../core/services/translation.service';
import { TPipe } from '../../../../shared/pipes/t.pipe';

type Links = { links: readonly { label: string; url: string }[] };

@Component({
  selector: 'app-projects-section',
  standalone: true,
  imports: [SectionContainerComponent, SectionHeadingComponent, TPipe],
  templateUrl: './projects-section.component.html',
  styleUrl: './projects-section.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProjectsSectionComponent {
  private readonly translationService = inject(TranslationService);

  readonly dir = this.translationService.dir;
  readonly projects = PORTFOLIO_CONFIG.projects;
  readonly current = signal(0);

  /** How far the ring is being dragged, in cards. */
  readonly drag = signal(0);
  private dragStart: { id: number; x: number; width: number } | null = null;
  private dragged = false;

  /** Where every card stands on the ring, relative to the current one. */
  readonly places = computed(() => {
    const count = this.projects.length;
    const direction = this.dir() === 'rtl' ? -1 : 1;

    return this.projects.map((_, index) => {
      const steps = index - this.current() + this.drag();
      const offset = ((((steps + count / 2) % count) + count) % count) - count / 2;
      const distance = Math.abs(offset);
      const side = Math.sign(offset) * direction;
      const near = Math.min(distance, 1);
      const x = side * (near * 62 + Math.max(0, distance - 1) * 30);
      const depth = -(near * 260 + Math.max(0, distance - 1) * 220);
      const turn = -side * near * 38;

      return {
        transform: `translateX(${x.toFixed(2)}%) translateZ(${depth.toFixed(1)}px) rotateY(${turn.toFixed(2)}deg)`,
        opacity: Math.min(1, Math.max(0, 2.6 - distance)),
        order: 10 - Math.round(distance),
      };
    });
  });

  hasGithubLink(project: Links): boolean {
    return project.links.some((link) => link.url.includes('github.com'));
  }

  hasVideoLink(project: Links): boolean {
    return project.links.some(
      (link) => link.url.includes('youtu.be') || link.url.includes('youtube.com'),
    );
  }

  select(index: number): void {
    if (this.dragged) {
      return;
    }
    this.current.set(index);
  }

  step(by: number): void {
    const count = this.projects.length;
    this.current.update((index) => (index + by + count) % count);
  }

  startDrag(event: PointerEvent): void {
    this.dragged = false;
    if (event.button !== 0) {
      return;
    }
    const ring = event.currentTarget as HTMLElement;
    const width = ring.firstElementChild?.clientWidth ?? ring.clientWidth;
    this.dragStart = { id: event.pointerId, x: event.clientX, width };
  }

  moveDrag(event: PointerEvent): void {
    const start = this.dragStart;
    if (!start || event.pointerId !== start.id) {
      return;
    }
    const distance = event.clientX - start.x;
    if (!this.dragged) {
      if (Math.abs(distance) < 8) {
        return;
      }
      this.dragged = true;
      (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    }
    const direction = this.dir() === 'rtl' ? -1 : 1;
    this.drag.set(Math.max(-1, Math.min(1, (distance / start.width) * 1.4)) * direction);
  }

  endDrag(event: PointerEvent): void {
    if (event.pointerId !== this.dragStart?.id) {
      return;
    }
    this.dragStart = null;
    const drag = this.drag();
    this.drag.set(0);
    if (Math.abs(drag) > 0.18) {
      this.step(-Math.sign(drag));
    }
  }
}

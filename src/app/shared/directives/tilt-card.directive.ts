import { DestroyRef, Directive, ElementRef, afterNextRender, inject, input } from '@angular/core';

/**
 * Turns a card towards the pointer. Children can add depth of their own with
 * `transform: translateZ(...)`, because the card keeps its 3D space.
 */
@Directive({
  selector: '[appTiltCard]',
  standalone: true,
  host: { class: 'tilt' },
})
export class TiltCardDirective {
  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly destroyRef = inject(DestroyRef);

  /** Largest rotation, in degrees. */
  readonly tiltStrength = input(6);

  constructor() {
    afterNextRender(() => {
      const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (still || !matchMedia('(hover: hover)').matches) {
        return;
      }

      const abort = new AbortController();
      const options = { passive: true, signal: abort.signal };
      this.destroyRef.onDestroy(() => abort.abort());

      // Measured on enter: the box of a card that is already turned is skewed.
      let rect = this.element.getBoundingClientRect();
      let scrollY = 0;
      this.element.addEventListener(
        'pointerenter',
        () => {
          rect = this.element.getBoundingClientRect();
          scrollY = window.scrollY;
        },
        options,
      );
      this.element.addEventListener(
        'pointermove',
        (event) => {
          const x = (event.clientX - rect.left) / rect.width - 0.5;
          const y = (event.clientY - rect.top + window.scrollY - scrollY) / rect.height - 0.5;
          const strength = this.tiltStrength();
          this.element.style.setProperty('--tilt-x', `${(-y * 2 * strength).toFixed(2)}deg`);
          this.element.style.setProperty('--tilt-y', `${(x * 2 * strength).toFixed(2)}deg`);
        },
        options,
      );
      this.element.addEventListener(
        'pointerleave',
        () => {
          this.element.style.removeProperty('--tilt-x');
          this.element.style.removeProperty('--tilt-y');
        },
        options,
      );
    });
  }
}

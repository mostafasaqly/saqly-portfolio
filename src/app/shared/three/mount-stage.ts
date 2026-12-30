import { DestroyRef, WritableSignal } from '@angular/core';
import type { Stage } from './stage';

export interface PointerStage extends Stage {
  /** Called as the pointer moves over the canvas, and with false when it leaves. */
  hover(active: boolean): void;
  click(): void;
  /** Whether the pointer is over something that can be clicked. */
  readonly clickable: boolean;
}

/** Creates a scene for a canvas, passes it the pointer and removes it with its owner. */
export async function mountStage<T extends PointerStage>(
  canvas: HTMLCanvasElement,
  target: WritableSignal<T | null>,
  destroyRef: DestroyRef,
  create: (reducedMotion: boolean) => Promise<() => T>,
): Promise<void> {
  const [build] = await Promise.all([
    create(matchMedia('(prefers-reduced-motion: reduce)').matches),
    // Labels are drawn into textures, so their font has to be there first.
    document.fonts.load('600 48px Cairo', 'Aع').catch(() => []),
  ]);
  if (destroyRef.destroyed) {
    return;
  }

  const stage = build();
  const abort = new AbortController();
  const options = { passive: true, signal: abort.signal };
  destroyRef.onDestroy(() => {
    abort.abort();
    stage.dispose();
  });

  const follow = (event: PointerEvent | MouseEvent) => {
    stage.setPointer(event.clientX, event.clientY);
    stage.hover(true);
    canvas.style.cursor = stage.clickable ? 'pointer' : '';
  };
  canvas.addEventListener('pointermove', follow, options);
  canvas.addEventListener('pointerleave', () => stage.hover(false), options);
  canvas.addEventListener(
    'click',
    (event) => {
      follow(event);
      stage.click();
    },
    options,
  );
  target.set(stage);
}

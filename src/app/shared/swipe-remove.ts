/** Duration must match `manila-sliding-row-exit` in `components.scss`. */
export const SLIDING_ROW_EXIT_MS = 280;

type IonItemSlidingEl = HTMLElement & { close: () => Promise<boolean> };

export function slidingFromEvent(event: Event): IonItemSlidingEl | null {
  return (event.target as HTMLElement | null)?.closest('ion-item-sliding') as IonItemSlidingEl | null;
}

/** Close the row, fade out, then remove it from the list in the caller. */
export async function fadeOutSlidingRow(sliding: IonItemSlidingEl | null): Promise<void> {
  if (!sliding) return;
  try {
    await sliding.close();
  } catch {
    /* already closed */
  }
  sliding.classList.add('manila-sliding-row--exit');
  await new Promise<void>((resolve) => {
    const done = () => {
      sliding.removeEventListener('animationend', onEnd);
      resolve();
    };
    const onEnd = (e: AnimationEvent) => {
      if (e.target === sliding) done();
    };
    sliding.addEventListener('animationend', onEnd);
    globalThis.setTimeout(done, SLIDING_ROW_EXIT_MS + 50);
  });
}
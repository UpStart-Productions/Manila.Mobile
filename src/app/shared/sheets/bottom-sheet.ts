import type { ModalOptions } from '@ionic/angular/standalone';
import { createAnimation } from '@ionic/angular/standalone';
import { dropFocus } from '../keyboard';

/**
 * Quick close for bottom sheets: the sheet slides down and the dark backdrop fades together in
 * 220ms, instead of Ionic's slower default (which also waits on the keyboard).
 */
export function fastSheetLeave(baseEl: HTMLElement) {
  const root = baseEl.shadowRoot ?? baseEl;
  const backdropEl = root.querySelector('ion-backdrop');
  const wrapperEl = root.querySelector('.modal-wrapper, .modal-shadow') as HTMLElement | null;
  const from = wrapperEl ? getComputedStyle(wrapperEl).transform : 'none';
  const backdrop = createAnimation()
    .addElement(backdropEl!)
    .fromTo('opacity', backdropEl ? getComputedStyle(backdropEl).opacity : '0.4', '0');
  const wrapper = createAnimation()
    .addElement(root.querySelectorAll('.modal-wrapper, .modal-shadow'))
    .keyframes([
      { offset: 0, transform: from === 'none' ? 'translateY(0)' : from },
      { offset: 1, transform: 'translateY(100%)' },
    ]);
  return createAnimation().addElement(baseEl).easing('cubic-bezier(0.32, 0.72, 0, 1)').duration(220).addAnimation([backdrop, wrapper]);
}

/** Shared settings for every Manila bottom sheet (menus, pickers, dates, quick add). */
export function bottomSheet(
  opts: { height?: 'auto' | number; /** Adds a full-height breakpoint so the handle can be dragged up. */ expandToFull?: boolean } = {},
): Partial<ModalOptions> {
  const auto = (opts.height ?? 'auto') === 'auto';
  const bp = auto ? 1 : (opts.height as number);
  const canExpand = opts.expandToFull && !auto && bp < 1;
  return {
    breakpoints: canExpand ? [0, bp, 1] : [0, bp],
    initialBreakpoint: bp,
    handle: true,
    // Ionic only protects a list's scrolling from the close swipe when the sheet is at full height
    // (breakpoint 1). Our tall pickers stop at 0.92, so without this a downward scroll closed them.
    // With it, a downward swipe scrolls the list and only closes the sheet once the list is at the top.
    expandToScroll: canExpand,
    cssClass: auto ? 'auto-height-sheet manila-bottom-sheet' : 'manila-bottom-sheet',
    leaveAnimation: fastSheetLeave,
  };
}

/** Lower the keyboard the moment a sheet starts closing, so the two don't animate one after the other. */
export function blurOnClose(modal: HTMLIonModalElement): void {
  void modal.onWillDismiss().then(() => dropFocus());
}

/**
 * Full-screen editor screens that open with the keyboard (description editor): slide up in the
 * keyboard's own 250ms on its curve, so the screen, keyboard and keyboard toolbar arrive together.
 * Ionic's default takes about twice as long.
 */
export function keyboardSyncedEnter(baseEl: HTMLElement) {
  const root = baseEl.shadowRoot ?? baseEl;
  const backdrop = createAnimation()
    .addElement(root.querySelector('ion-backdrop')!)
    .fromTo('opacity', '0.01', 'var(--backdrop-opacity)');
  const wrapper = createAnimation()
    .addElement(root.querySelectorAll('.modal-wrapper, .modal-shadow'))
    .fromTo('transform', 'translateY(100vh)', 'translateY(0)');
  return createAnimation()
    .addElement(baseEl)
    .easing('cubic-bezier(0.17, 0.59, 0.4, 0.77)')
    .duration(250)
    .addAnimation([backdrop, wrapper]);
}

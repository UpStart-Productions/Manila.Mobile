import { Capacitor } from '@capacitor/core';
import { Keyboard } from '@capacitor/keyboard';

/**
 * An off-screen input focused synchronously in a tap, so iOS opens the keyboard right away.
 * Only for full-screen editors opened synchronously from the same screen (e.g. task description).
 * Never with lazy-loaded ion-modals (search) or card overlays — the keyboard rises, drops, then rises again.
 */
export function keyboardStandIn(): HTMLInputElement {
  const input = document.createElement('input');
  input.setAttribute('aria-hidden', 'true');
  input.tabIndex = -1;
  // lint-styles-ignore: iOS zooms into inputs under 16px, which would jump the page.
  input.style.cssText = 'position:fixed;top:0;left:0;width:1px;height:1px;opacity:0;font-size:16px;';
  document.body.appendChild(input);
  input.focus();
  return input;
}

/**
 * After a sheet closes, Ionic hands focus back to the page, which can land in a text box and bring
 * the keyboard back. Drop focus instead so the keyboard stays down.
 */
export function dropFocus(): void {
  (document.activeElement as HTMLElement | null)?.blur?.();
  setTimeout(() => (document.activeElement as HTMLElement | null)?.blur?.(), 50);
  if (Capacitor.isNativePlatform()) void Keyboard.hide().catch(() => undefined);
}

/**
 * Remove a stand-in input once focus has moved off it (the new screen's editor took over), or after
 * `maxMs` at the latest. Removing it earlier drops the keyboard, and iOS won't raise it again
 * without another tap.
 */
export function releaseStandInWhenFocusMoves(input: HTMLInputElement, maxMs = 1500): void {
  const started = Date.now();
  const check = () => {
    if (document.activeElement !== input || Date.now() - started > maxMs) input.remove();
    else requestAnimationFrame(check);
  };
  requestAnimationFrame(check);
}

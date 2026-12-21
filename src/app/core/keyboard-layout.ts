import { Capacitor } from '@capacitor/core';
import { Keyboard, KeyboardResize } from '@capacitor/keyboard';

/**
 * One app-wide answer to "things should move with the keyboard".
 *
 * The Keyboard plugin's own resizing ("native") shrinks the web view only after the keyboard has
 * finished animating plus 0.2s (KeyboardPlugin setKeyboardHeight:delay:), so every footer, comment
 * box and bottom sheet arrived a beat after the keyboard. Instead we turn plugin resizing off and,
 * the moment iOS says the keyboard is coming (keyboardWillShow, with its final height), set
 * --keyboard-height on <html>. theme/components.scss shrinks ion-app by that much on the keyboard's
 * own curve, so the whole app (pages, footers, Ionic sheets, the Add task sheet) rides up with it.
 * While the keyboard is up --ion-safe-area-bottom is 0, so nothing leaves a home-indicator gap.
 *
 * Screens never handle the keyboard themselves; anything pinned to the bottom just works.
 *
 * Android: Capacitor's SystemBars already pads the window by the keyboard's height, so the web view
 * is shrunk natively. Setting --keyboard-height there too lifts the app twice (login form shot off
 * the top), so Android only gets the keyboard-open class.
 *
 * The page itself never scrolls (Ionic scrolls inside ion-content). Android has no setScroll, and
 * the web view (or Quill revealing its caret) scrolls the page to show a field near the bottom while
 * the keyboard is still coming, which lifts it a second time (the message box shot to the top with
 * no caret). So on Android the page is snapped back to the top whenever it moves.
 */
export function startKeyboardLayout(): void {
  if (!Capacitor.isNativePlatform()) return;
  const root = document.documentElement;
  if (Capacitor.getPlatform() === 'android') {
    window.addEventListener('scroll', resetPageScroll, { passive: true });
    window.visualViewport?.addEventListener('scroll', resetPageScroll, { passive: true });
    void Keyboard.addListener('keyboardWillShow', () => {
      root.classList.add('keyboard-open');
      resetPageScroll();
    });
    void Keyboard.addListener('keyboardDidShow', resetPageScroll);
    void Keyboard.addListener('keyboardWillHide', () => root.classList.remove('keyboard-open'));
    return;
  }
  // Also set in capacitor.config.ts; set here too so it applies without a native rebuild.
  void Keyboard.setResizeMode({ mode: KeyboardResize.None });
  // The page never scrolls as a whole (Ionic scrolls inside ion-content). Without this iOS pans the
  // web view to reveal a focused input and can leave it shifted.
  void Keyboard.setScroll({ isDisabled: true });

  void Keyboard.addListener('keyboardWillShow', ({ keyboardHeight }) => {
    root.style.setProperty('--keyboard-height', `${keyboardHeight}px`);
    root.classList.add('keyboard-open');
  });
  void Keyboard.addListener('keyboardWillHide', () => {
    root.style.setProperty('--keyboard-height', '0px');
    root.classList.remove('keyboard-open');
  });
}

/** Put the page back at the top if anything scrolled it as a whole. */
export function resetPageScroll(): void {
  if (window.scrollX || window.scrollY || window.visualViewport?.offsetTop) window.scrollTo(0, 0);
}

/**
 * Footer composers sit outside ion-content. Focusing them can snap the page's ion-content scroll back
 * to the top on iOS while the keyboard comes up; keep the reader's place for a beat.
 */
export function preserveIonContentScroll(durationMs = 450): void {
  const ionContent = document.querySelector('.ion-page:not(.ion-page-hidden) ion-content') as
    | (HTMLElement & { getScrollElement?: () => Promise<HTMLElement> })
    | null;
  if (!ionContent?.getScrollElement) return;
  void ionContent.getScrollElement().then((scrollEl) => {
    const y = scrollEl.scrollTop;
    if (y < 8) return;
    const until = performance.now() + durationMs;
    const stick = () => {
      if (scrollEl.scrollTop < y - 1) scrollEl.scrollTop = y;
      if (performance.now() < until) requestAnimationFrame(stick);
    };
    stick();
    const onScroll = () => {
      if (scrollEl.scrollTop < y - 1) scrollEl.scrollTop = y;
    };
    scrollEl.addEventListener('scroll', onScroll, { passive: true });
    window.setTimeout(() => scrollEl.removeEventListener('scroll', onScroll), durationMs);
  });
}

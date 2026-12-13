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
 */
export function startKeyboardLayout(): void {
  if (!Capacitor.isNativePlatform()) return;
  const root = document.documentElement;
  if (Capacitor.getPlatform() === 'android') {
    void Keyboard.addListener('keyboardWillShow', () => root.classList.add('keyboard-open'));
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

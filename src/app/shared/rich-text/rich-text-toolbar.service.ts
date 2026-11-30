import { Injectable } from '@angular/core';
import { BehaviorSubject, Observable } from 'rxjs';
import { Keyboard } from '@capacitor/keyboard';
import { Capacitor } from '@capacitor/core';

/** Formats the floating keyboard toolbar can apply. */
export type RichFormat = 'header1' | 'header2' | 'header3' | 'bold' | 'italic' | 'underline' | 'strike' | 'bullet' | 'ordered';

export interface RichToolbarState {
  /** Editor focused and keyboard up: show the bar. */
  isVisible: boolean;
  /** Pixels between the bottom of the window and the top of the keyboard (0 when the web view resizes itself). */
  bottomOffset: number;
  active: Record<RichFormat, boolean>;
}

const NONE: Record<RichFormat, boolean> = {
  header1: false,
  header2: false,
  header3: false,
  bold: false,
  italic: false,
  underline: false,
  strike: false,
  bullet: false,
  ordered: false,
};

/**
 * Shared state between the rich-text editor and its floating keyboard toolbar.
 *
 * Trimmed to text formatting and positioned from visualViewport so it sits on the keyboard whether
 * or not the web view resizes.
 */
@Injectable({ providedIn: 'root' })
export class RichTextToolbarService {
  private readonly editor$ = new BehaviorSubject<any>(null);
  private readonly state$ = new BehaviorSubject<RichToolbarState>({ isVisible: false, bottomOffset: 0, active: { ...NONE } });
  private focused = false;
  private keyboardOpen = !Capacitor.isNativePlatform();
  private blurTimer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    void this.listenToKeyboard();
    this.listenToViewport();
  }

  get editor(): Observable<any> {
    return this.editor$.asObservable();
  }

  get state(): Observable<RichToolbarState> {
    return this.state$.asObservable();
  }

  get currentEditor(): any {
    return this.editor$.value;
  }

  register(editor: any): void {
    this.editor$.next(editor);
    editor.on('selection-change', () => this.refreshActive());
    editor.on('text-change', () => this.refreshActive());
    this.publish();
  }

  unregister(editor: any): void {
    if (this.editor$.value === editor) {
      this.editor$.next(null);
      this.focused = false;
      this.publish();
    }
  }

  notifyFocus(): void {
    if (this.blurTimer) clearTimeout(this.blurTimer);
    this.focused = true;
    this.publish();
  }

  /** Debounced so tapping a toolbar button (which briefly blurs) doesn't hide the bar. */
  notifyBlur(): void {
    this.blurTimer = setTimeout(() => {
      this.focused = false;
      this.publish();
    }, 180);
  }

  toggle(format: RichFormat): void {
    const editor = this.editor$.value;
    if (!editor) return;
    const on = !this.state$.value.active[format];
    switch (format) {
      case 'header1':
      case 'header2':
      case 'header3':
        editor.format('header', on ? Number(format.slice(-1)) : false, 'user');
        break;
      case 'bullet':
      case 'ordered':
        editor.format('list', on ? format : false, 'user');
        break;
      default:
        editor.format(format, on, 'user');
    }
    this.refreshActive();
  }

  refreshActive(): void {
    const editor = this.editor$.value;
    if (!editor) return;
    try {
      const f = editor.getFormat();
      this.state$.next({
        ...this.state$.value,
        active: {
          header1: f.header === 1,
          header2: f.header === 2,
          header3: f.header === 3,
          bold: !!f.bold,
          italic: !!f.italic,
          underline: !!f.underline,
          strike: !!f.strike,
          bullet: f.list === 'bullet',
          ordered: f.list === 'ordered',
        },
      });
    } catch {
      /* editor not ready */
    }
  }

  private publish(): void {
    this.state$.next({
      ...this.state$.value,
      isVisible: !!this.editor$.value && this.focused && this.keyboardOpen,
      bottomOffset: this.keyboardOverlap(),
    });
  }

  private keyboardOverlap(): number {
    const vv = typeof window !== 'undefined' ? window.visualViewport : null;
    if (!vv) return 0;
    return Math.max(0, Math.round(window.innerHeight - (vv.height + vv.offsetTop)));
  }

  private async listenToKeyboard(): Promise<void> {
    if (!Capacitor.isNativePlatform()) return;
    try {
      await Keyboard.addListener('keyboardWillShow', () => {
        this.keyboardOpen = true;
        this.publish();
      });
      await Keyboard.addListener('keyboardDidShow', () => {
        this.keyboardOpen = true;
        this.publish();
      });
      await Keyboard.addListener('keyboardWillHide', () => {
        this.keyboardOpen = false;
        this.publish();
      });
    } catch {
      this.keyboardOpen = true;
    }
  }

  private listenToViewport(): void {
    const vv = typeof window !== 'undefined' ? window.visualViewport : null;
    if (!vv) return;
    const update = () => this.publish();
    vv.addEventListener('resize', update);
    vv.addEventListener('scroll', update);
  }
}

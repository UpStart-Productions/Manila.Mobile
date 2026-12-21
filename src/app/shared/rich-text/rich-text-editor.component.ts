import { Component, ElementRef, EventEmitter, Input, OnDestroy, OnInit, Output, forwardRef, inject } from '@angular/core';
import { FormsModule, ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import { QuillEditorComponent } from 'ngx-quill';
import 'quill-mention/autoregister';
import { Capacitor } from '@capacitor/core';
import { Keyboard } from '@capacitor/keyboard';
import { preserveIonContentScroll, resetPageScroll } from '../../core/keyboard-layout';
import { RichTextToolbarService } from './rich-text-toolbar.service';
import { MentionScope, MentionService } from './mention.service';

/**
 * Quill editor with no built-in toolbar: formatting comes from the floating keyboard toolbar
 * (app-rich-text-toolbar). Value is HTML, the same format the Manila web editor stores.
 *
 */
@Component({
  selector: 'app-rich-text-editor',
  imports: [FormsModule, QuillEditorComponent],
  providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => RichTextEditorComponent), multi: true }],
  template: `
    <quill-editor
      class="rte t-rich"
      [(ngModel)]="content"
      [modules]="modules"
      [placeholder]="placeholder"
      [readOnly]="disabled"
      (onEditorCreated)="created($event)"
      (ngModelChange)="changed($event)"
    ></quill-editor>
  `,
  styles: [
    `
      :host {
        display: block;
      }
      /* Quill's own frame off; text uses the app's rich-text style (theme/typography.scss .t-rich). */
      /* Full width even while empty (inline-block shrank an empty box to a sliver). */
      :host ::ng-deep quill-editor {
        display: block;
      }
      :host ::ng-deep .ql-container {
        position: relative;
        font: inherit;
        border: 0;
      }
      :host ::ng-deep .ql-editor {
        padding: 0 0 6rem;
        -webkit-tap-highlight-color: transparent;
      }
      :host ::ng-deep .ql-editor,
      :host ::ng-deep .ql-editor:focus {
        outline: none;
      }
      /* Placeholder: one line across the box (it wrapped a letter per line in the message composer). */
      :host ::ng-deep .ql-editor.ql-blank::before {
        left: 0;
        right: 0;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
        pointer-events: none;
        font-style: normal;
        color: var(--manila-text-faint);
      }
    `,
  ],
})
export class RichTextEditorComponent implements ControlValueAccessor, OnInit, OnDestroy {
  @Input() placeholder = 'Start writing…';
  /** Focus the editor and put the caret at the end once it exists. */
  @Input() autofocus = false;
  /** Turn on @mentions, scoped to a project/account for better suggestions. Null turns them off. */
  @Input() mentions: MentionScope | null = {};
  /** Use the floating keyboard toolbar. Off for editors with their own buttons (the comment composer). */
  @Input() useToolbar = true;
  /** Element the @ list sits above; defaults to the keyboard toolbar, else the editor. */
  @Input() mentionAnchor?: HTMLElement | null;
  /** Shortest height of the writing area (CSS length). */
  @Input() minHeight = '40vh';
  /** Bottom composers: do not let Quill scroll ion-content when the caret is focused. */
  @Input() preventCaretScroll = false;
  @Output() readonly ready = new EventEmitter<any>();

  private readonly toolbar = inject(RichTextToolbarService);
  private readonly host = inject(ElementRef);
  private readonly mentionService = inject(MentionService);

  content = '';
  disabled = false;
  modules: Record<string, unknown> = { toolbar: false };
  private editor: any = null;
  private onChange: (v: string) => void = () => undefined;
  private onTouched: () => void = () => undefined;

  ngOnInit(): void {
    if (this.mentions) {
      this.modules = {
        toolbar: false,
        mention: this.mentionService.module(this.mentions, () => this.anchor()),
      };
    }
  }

  /** Opens the @ list as if "@" was typed (the toolbar's and composer's @ buttons). */
  mention(): void {
    if (!this.editor) return;
    this.editor.focus();
    this.editor.getModule('mention')?.openMenu('@');
  }

  get quill(): any {
    return this.editor;
  }

  private anchor(): HTMLElement | null {
    if (this.mentionAnchor) return this.mentionAnchor;
    const bar = document.querySelector('app-rich-text-toolbar .bar.shown') as HTMLElement | null;
    return bar ?? (this.host.nativeElement as HTMLElement);
  }

  created(editor: any): void {
    this.editor = editor;
    // Quill scrolls every ancestor, the page included, to show the caret. Only scroll containers may
    // move; scrolling the page lifts a bottom composer off-screen on Android (core/keyboard-layout.ts).
    const scrollRectIntoView = editor.scrollRectIntoView.bind(editor);
    editor.scrollRectIntoView = (rect: DOMRect) => {
      if (this.preventCaretScroll) {
        resetPageScroll();
        preserveIonContentScroll();
        return;
      }
      scrollRectIntoView(rect);
      resetPageScroll();
    };
    const root = editor.root as HTMLElement;
    root.style.minHeight = this.minHeight;
    if (!this.useToolbar) root.style.paddingBottom = '0';
    if (this.useToolbar) {
      this.toolbar.register(editor);
      root.addEventListener('focusin', () => this.toolbar.notifyFocus());
      root.addEventListener('focusout', () => this.toolbar.notifyBlur());
    }
    root.addEventListener('focusin', () => {
      if (this.preventCaretScroll) {
        resetPageScroll();
        preserveIonContentScroll();
      }
    });
    root.addEventListener('focusout', () => this.onTouched());
    this.apply(this.content);
    this.ready.emit(editor);
    if (this.autofocus) this.focusWhenVisible(editor);
  }

  /**
   * Autofocus. The editor is usually created inside a sheet before Ionic shows it (still
   * display:none), where focus() silently does nothing, so the keyboard never came up. Keep trying
   * each frame until the editor really has focus (about a second at most). The opener holds the
   * keyboard up with a stand-in input meanwhile (shared/keyboard.ts), and focus moves straight over.
   */
  private focusWhenVisible(editor: any, triesLeft = 60): void {
    const root = editor.root as HTMLElement;
    if (root.isConnected && root.getClientRects().length) {
      // setSelection focuses too; a separate focus() first moved the caret twice (double blink).
      editor.setSelection(editor.getLength(), 0, 'user');
      if (root.contains(document.activeElement)) {
        // Android's web view focuses without raising the keyboard when no tap started it.
        if (Capacitor.getPlatform() === 'android') void Keyboard.show().catch(() => undefined);
        return;
      }
    }
    if (triesLeft > 0) requestAnimationFrame(() => this.focusWhenVisible(editor, triesLeft - 1));
  }

  changed(value: string | null): void {
    this.content = value ?? '';
    this.onChange(this.content);
  }

  ngOnDestroy(): void {
    if (this.editor && this.useToolbar) this.toolbar.unregister(this.editor);
  }

  writeValue(value: string | null): void {
    const next = value ?? '';
    if (next === this.content) return;
    this.content = next;
    if (this.editor) this.apply(next);
  }

  registerOnChange(fn: (v: string) => void): void {
    this.onChange = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }

  setDisabledState(disabled: boolean): void {
    this.disabled = disabled;
  }

  /** Through Quill's clipboard so its model matches the DOM (setting innerHTML desyncs it). */
  private apply(html: string): void {
    if (!this.editor?.clipboard) return;
    if (!html) this.editor.setText('');
    else this.editor.clipboard.dangerouslyPasteHTML(html);
  }
}

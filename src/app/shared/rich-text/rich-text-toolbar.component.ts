import { Component, OnDestroy, inject, signal } from '@angular/core';
import { Subscription } from 'rxjs';
import { AlertController } from '@ionic/angular/standalone';
import { Capacitor } from '@capacitor/core';
import { Keyboard } from '@capacitor/keyboard';
import { LucideAngularModule } from 'lucide-angular';
import { RichFormat, RichTextToolbarService, RichToolbarState } from './rich-text-toolbar.service';

interface Tool {
  format?: RichFormat;
  label?: string;
  icon?: string;
  aria: string;
  cls?: string;
}

/**
 * Formatting bar that floats on top of the keyboard while a rich-text editor has focus (Asana style:
 * a scrolling pill of tools plus a round "hide keyboard" button). Put one on any screen that has an
 * app-rich-text-editor.
 */
@Component({
  selector: 'app-rich-text-toolbar',
  imports: [LucideAngularModule],
  template: `
    <div class="bar" [class.shown]="state().isVisible" [style.bottom.px]="state().bottomOffset">
      <div class="pill">
        <button type="button" class="tool" aria-label="Mention someone" (mousedown)="$event.preventDefault()" (click)="mention()">
          <i-lucide name="at-sign" [size]="20"></i-lucide>
        </button>
        <button type="button" class="tool" aria-label="Link" (mousedown)="$event.preventDefault()" (click)="link()">
          <i-lucide name="link" [size]="20"></i-lucide>
        </button>
        @for (t of tools; track t.aria) {
          <button
            type="button"
            class="tool"
            [class.on]="t.format && state().active[t.format]"
            [attr.aria-label]="t.aria"
            [attr.aria-pressed]="t.format ? state().active[t.format] : null"
            (mousedown)="$event.preventDefault()"
            (click)="t.format && toolbar.toggle(t.format)"
          >
            @if (t.icon) {
              <i-lucide [name]="t.icon" [size]="20"></i-lucide>
            } @else {
              <span class="label" [class]="t.cls">{{ t.label }}</span>
            }
          </button>
        }
      </div>
      <button type="button" class="hide" aria-label="Hide keyboard" (mousedown)="$event.preventDefault()" (click)="hideKeyboard()">
        <i-lucide name="keyboard" [size]="22"></i-lucide>
      </button>
    </div>
  `,
  styles: [
    `
      .bar {
        position: fixed;
        left: 0;
        right: 0;
        z-index: 99999;
        display: flex;
        align-items: center;
        gap: 0.5rem;
        padding: 0.375rem 0.625rem 0.5rem;
        transform: translateY(150%);
        opacity: 0;
        pointer-events: none;
        transition: transform 0.25s cubic-bezier(0.32, 0.72, 0, 1), opacity 0.2s ease;
      }
      .bar.shown {
        transform: none;
        opacity: 1;
        pointer-events: auto;
      }
      .pill,
      .hide {
        background: rgba(255, 255, 255, 0.96);
        border: 1px solid var(--manila-border);
        box-shadow: var(--shadow-card);
        -webkit-backdrop-filter: blur(16px);
        backdrop-filter: blur(16px);
      }
      .pill {
        flex: 1;
        min-width: 0;
        display: flex;
        align-items: center;
        gap: 0.125rem;
        height: 3.25rem;
        padding: 0 0.375rem;
        border-radius: 999px;
        overflow-x: auto;
        scrollbar-width: none;
      }
      .pill::-webkit-scrollbar {
        display: none;
      }
      .tool {
        flex: 0 0 auto;
        min-width: 2.5rem;
        height: 2.5rem;
        display: flex;
        align-items: center;
        justify-content: center;
        border: 0;
        border-radius: 999px;
        background: transparent;
        color: var(--manila-navy-text);
        -webkit-tap-highlight-color: transparent;
      }
      .tool.on {
        background: var(--manila-ocean-100);
        color: var(--manila-ocean-dark);
      }
      .label {
        font: var(--t-body-strong);
      }
      .label.b {
        font-weight: var(--weight-semibold);
      }
      .label.i {
        font-style: italic;
        font-family: Georgia, serif;
      }
      .label.u {
        text-decoration: underline;
      }
      .label.s {
        text-decoration: line-through;
      }
      .hide {
        flex: 0 0 auto;
        width: 3.25rem;
        height: 3.25rem;
        display: flex;
        align-items: center;
        justify-content: center;
        border-radius: 50%;
        color: var(--manila-navy-text);
      }
    `,
  ],
})
export class RichTextToolbarComponent implements OnDestroy {
  readonly toolbar = inject(RichTextToolbarService);
  private readonly alerts = inject(AlertController);
  readonly state = signal<RichToolbarState>({ isVisible: false, bottomOffset: 0, active: {} as RichToolbarState['active'] });
  private readonly sub: Subscription = this.toolbar.state.subscribe((s) => this.state.set(s));

  readonly tools: Tool[] = [
    { format: 'header1', label: 'H1', aria: 'Heading 1' },
    { format: 'header2', label: 'H2', aria: 'Heading 2' },
    { format: 'header3', label: 'H3', aria: 'Heading 3' },
    { format: 'bold', label: 'B', cls: 'b', aria: 'Bold' },
    { format: 'italic', label: 'I', cls: 'i', aria: 'Italic' },
    { format: 'underline', label: 'U', cls: 'u', aria: 'Underline' },
    { format: 'strike', label: 'S', cls: 's', aria: 'Strikethrough' },
    { format: 'bullet', icon: 'list', aria: 'Bulleted list' },
    { format: 'ordered', icon: 'list-ordered', aria: 'Numbered list' },
  ];

  ngOnDestroy(): void {
    this.sub.unsubscribe();
  }

  mention(): void {
    const editor = this.toolbar.currentEditor;
    if (!editor) return;
    editor.focus();
    editor.getModule('mention')?.openMenu('@');
  }

  async hideKeyboard(): Promise<void> {
    if (Capacitor.isNativePlatform()) await Keyboard.hide().catch(() => undefined);
    else this.toolbar.currentEditor?.blur();
  }

  /** Link the selected text (or edit/remove the link under the caret). */
  async link(): Promise<void> {
    const editor = this.toolbar.currentEditor;
    if (!editor) return;
    const range = editor.getSelection(true);
    const current = (editor.getFormat(range) as { link?: string }).link ?? '';
    if (!current && (!range || range.length === 0)) {
      const a = await this.alerts.create({ header: 'Select some text', message: 'Select the words you want to turn into a link.', buttons: ['OK'] });
      await a.present();
      return;
    }
    const alert = await this.alerts.create({
      header: current ? 'Edit link' : 'Add link',
      inputs: [{ name: 'url', type: 'url', placeholder: 'https://', value: current }],
      buttons: [
        { text: 'Cancel', role: 'cancel' },
        ...(current ? [{ text: 'Remove', role: 'destructive', handler: () => void editor.format('link', false, 'user') }] : []),
        {
          text: current ? 'Update' : 'Add',
          handler: (data: { url?: string }) => {
            let url = data?.url?.trim();
            if (!url) return;
            if (!/^(https?:|mailto:|tel:)/i.test(url)) url = `https://${url}`;
            editor.setSelection(range.index, range.length, 'silent');
            editor.format('link', url, 'user');
          },
        },
      ],
    });
    await alert.present();
  }
}

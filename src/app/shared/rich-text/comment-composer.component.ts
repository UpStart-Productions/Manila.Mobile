import { Component, ElementRef, EventEmitter, Input, Output, ViewChild, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { IonSpinner } from '@ionic/angular/standalone';
import { LucideAngularModule } from 'lucide-angular';
import { RichTextEditorComponent } from './rich-text-editor.component';
import { MentionScope } from './mention.service';

/**
 * Comment box (Asana style): a rounded card with the rich-text editor, an @ button, an "Aa" button
 * that shows bold / italic / lists, and a round send button. @mentions notify people, same as the web.
 */
@Component({
  selector: 'app-comment-composer',
  imports: [FormsModule, IonSpinner, LucideAngularModule, RichTextEditorComponent],
  template: `
    <div class="card" #card (click)="focusEditor($event)">
      <!-- Optional fields above the text (a new topic's title). -->
      <ng-content select="[composerHead]"></ng-content>
      <app-rich-text-editor
        #editor
        class="editor"
        [(ngModel)]="html"
        [useToolbar]="false"
        [mentions]="mentions"
        [mentionAnchor]="card"
        minHeight="1.5rem"
        [preventCaretScroll]="true"
        [autofocus]="autofocus"
        [placeholder]="placeholder"
        (ready)="onReady($event)"
      ></app-rich-text-editor>

      @if (showFormats()) {
        <div class="formats">
          @for (f of formats; track f.key) {
            <button type="button" class="fmt" [class.on]="active()[f.key]" [attr.aria-label]="f.aria" (mousedown)="$event.preventDefault()" (click)="toggle(f.key)">
              @if (f.icon) {
                <i-lucide [name]="f.icon" [size]="18"></i-lucide>
              } @else {
                <span [class]="f.cls">{{ f.label }}</span>
              }
            </button>
          }
        </div>
      }

      <div class="row">
        <button type="button" class="manila-icon-btn" aria-label="Mention someone" (mousedown)="$event.preventDefault()" (click)="editor.mention()">
          <i-lucide name="at-sign" [size]="22"></i-lucide>
        </button>
        <button type="button" class="manila-icon-btn" [class.is-on]="showFormats()" aria-label="Formatting" (mousedown)="$event.preventDefault()" (click)="showFormats.set(!showFormats())">
          <i-lucide name="type" [size]="22"></i-lucide>
        </button>
        @if (photo) {
          <button
            type="button"
            class="manila-icon-btn"
            [disabled]="busy || photoBusy"
            aria-label="Send a photo"
            (mousedown)="$event.preventDefault()"
            (click)="photoClick.emit()"
          >
            @if (photoBusy) {
              <ion-spinner name="crescent"></ion-spinner>
            } @else {
              <i-lucide name="camera" [size]="22"></i-lucide>
            }
          </button>
        }
        <!-- Optional extra controls beside the camera (a new topic's Urgent flag). -->
        <ng-content select="[composerTools]"></ng-content>
        <span class="spacer"></span>
        <!-- Optional content just left of send (a topic's people). -->
        <ng-content select="[composerEnd]"></ng-content>
        <button type="button" class="manila-icon-btn manila-icon-btn--primary" [disabled]="empty() || busy" aria-label="Post comment" (mousedown)="$event.preventDefault()" (click)="submit()">
          <i-lucide name="arrow-up" [size]="22"></i-lucide>
        </button>
      </div>
      <!-- Optional panel under the controls (New message: the people to message). -->
      <ng-content select="[composerPanel]"></ng-content>
    </div>
  `,
  styles: [
    `
      :host {
        display: block;
        padding: 0.5rem 0.75rem calc(0.5rem + var(--ion-safe-area-bottom, 0px));
        background: var(--manila-card);
      }
      .card {
        border: 1px solid var(--manila-border);
        border-radius: var(--radius-xl);
        background: var(--manila-card);
        box-shadow: var(--shadow-card);
        padding: var(--space-3) var(--space-3) var(--space-2) var(--space-4);
      }
      .editor {
        max-height: 9rem;
        overflow-y: auto;
      }
      .row {
        display: flex;
        align-items: center;
        gap: 0.25rem;
        margin-top: 0.5rem;
      }
      .spacer {
        flex: 1;
      }
      .formats {
        display: flex;
        gap: 0.125rem;
        margin-top: 0.5rem;
        overflow-x: auto;
      }
      .fmt {
        flex: 0 0 auto;
        min-width: 2.25rem;
        height: 2.25rem;
        display: flex;
        align-items: center;
        justify-content: center;
        border: 0;
        border-radius: 999px;
        background: transparent;
        color: var(--manila-navy-text);
        font: var(--t-body-strong);
      }
      .fmt.on {
        background: var(--manila-ocean-100);
        color: var(--manila-ocean-dark);
      }
      .i {
        font-style: italic;
        font-family: Georgia, serif;
      }
      .u {
        text-decoration: underline;
      }
      .s {
        text-decoration: line-through;
      }
    `,
  ],
})
export class CommentComposerComponent {
  @Input() placeholder = '';
  /** Caret in the box and keyboard up as soon as the screen opens (replying is the screen's job). */
  @Input() autofocus = false;
  @Input() mentions: MentionScope = {};
  /** True while the parent is saving; the send button waits. */
  @Input() busy = false;
  /** Show a camera control (property messages). */
  @Input() photo = false;
  /** True while a photo is uploading. */
  @Input() photoBusy = false;
  /** HTML of the comment (same format as the web editor). */
  @Output() readonly send = new EventEmitter<string>();
  @Output() readonly photoClick = new EventEmitter<void>();
  @ViewChild('editor') editor!: RichTextEditorComponent;
  @ViewChild('card', { read: ElementRef }) card?: ElementRef<HTMLElement>;

  html = '';
  readonly showFormats = signal(false);
  readonly active = signal<Record<string, boolean>>({});
  readonly formats = [
    { key: 'bold', label: 'B', cls: '', aria: 'Bold' },
    { key: 'italic', label: 'I', cls: 'i', aria: 'Italic' },
    { key: 'underline', label: 'U', cls: 'u', aria: 'Underline' },
    { key: 'strike', label: 'S', cls: 's', aria: 'Strikethrough' },
    { key: 'bullet', icon: 'list', aria: 'Bulleted list' },
    { key: 'ordered', icon: 'list-ordered', aria: 'Numbered list' },
  ] as { key: string; label?: string; cls?: string; icon?: string; aria: string }[];

  private quill: any;

  onReady(quill: any): void {
    this.quill = quill;
    const refresh = () => {
      const f = quill.getFormat();
      this.active.set({
        bold: !!f.bold,
        italic: !!f.italic,
        underline: !!f.underline,
        strike: !!f.strike,
        bullet: f.list === 'bullet',
        ordered: f.list === 'ordered',
      });
    };
    quill.on('selection-change', refresh);
    quill.on('text-change', refresh);
  }

  /**
   * A tap anywhere on the card (not just the one-line text area) puts the caret in the editor.
   * Runs inside the tap, so iOS raises the keyboard.
   */
  focusEditor(event: Event): void {
    if (!this.quill || this.quill.hasFocus()) return;
    if ((event.target as HTMLElement).closest('button, input, label, [composerHead], [composerPanel]')) return;
    this.quill.focus();
  }

  empty(): boolean {
    return !this.quill || this.quill.getText().trim().length === 0 && !this.html.includes('class="mention"');
  }

  toggle(key: string): void {
    if (!this.quill) return;
    const on = !this.active()[key];
    if (key === 'bullet' || key === 'ordered') this.quill.format('list', on ? key : false, 'user');
    else this.quill.format(key, on, 'user');
  }

  submit(): void {
    if (this.empty() || this.busy) return;
    this.send.emit(this.html);
  }

  /** Put existing text in the box to change it (editing a message), with the caret at its end. */
  load(html: string): void {
    this.html = html;
    setTimeout(() => {
      if (!this.quill) return;
      this.quill.focus();
      this.quill.setSelection(this.quill.getLength(), 0);
    });
  }

  /** Parent calls this after the comment posts. */
  clear(): void {
    this.html = '';
    this.quill?.setText('');
    this.showFormats.set(false);
  }
}

import { Component, computed, input } from '@angular/core';
import { hasRichContent, isRichHtml, richContentHtml } from './rich-content.util';

/**
 * Read-only notes, descriptions, and other copy from the web editor.
 * Angular sanitizes [innerHTML]; plain text keeps pre-line breaks via `.t-pre`.
 */
@Component({
  selector: 'app-rich-content',
  template: `
    @if (has()) {
      @if (htmlMode()) {
        <div [class]="klass()" class="t-rich" [innerHTML]="html()"></div>
      } @else {
        <div [class]="klass()" class="t-pre">{{ plain() }}</div>
      }
    }
  `,
})
export class RichContentComponent {
  /** Stored HTML or plain text. */
  readonly value = input<string | null | undefined>(undefined, { alias: 'content' });
  /** Typography wrapper, e.g. `t-body` or `t-body t-secondary`. */
  readonly klass = input('t-body');

  readonly has = computed(() => hasRichContent(this.value()));
  readonly htmlMode = computed(() => isRichHtml(this.value() ?? ''));
  readonly html = computed(() => richContentHtml(this.value()));
  readonly plain = computed(() => this.value()?.trim() ?? '');
}
import { Component, EventEmitter, Input, Output, inject } from '@angular/core';
import { LucideAngularModule } from 'lucide-angular';
import { PickOption } from './picker-sheet.component';
import { PickerService } from './picker.service';

/** A form field that opens the shared picker sheet (replaces ion-select). */
@Component({
  selector: 'app-picker-field',
  imports: [LucideAngularModule],
  host: {
    class: 'manila-field manila-field--row picker-field',
    role: 'button',
    tabindex: '0',
    '(click)': 'open()',
    '[class.picker-field--action]': '!!actionLabel',
  },
  template: `
    <span class="manila-field__label">{{ label }}</span>
    <span class="picker-field__value t-body t-ellipsis" [class.t-faint]="!selected">{{ selected?.label ?? placeholder }}</span>
    @if (actionLabel) {
      <span class="picker-field__action t-secondary t-accent">{{ actionLabel }}</span>
    } @else {
      <i-lucide name="chevron-right" [size]="18" class="t-faint"></i-lucide>
    }
  `,
  styles: [
    `
      /* Label left, chosen value right, like an iOS settings row. */
      :host {
        gap: var(--space-2);
        -webkit-tap-highlight-color: transparent;
      }
      :host:not(.picker-field--action) .manila-field__label {
        margin-right: auto;
      }
      .picker-field__value {
        min-width: 0;
        text-align: right;
      }
      :host.picker-field--action {
        justify-content: flex-start;
        gap: var(--space-3);
      }
      :host.picker-field--action .picker-field__value {
        flex: 1;
        text-align: left;
      }
      .picker-field__action {
        flex: 0 0 auto;
        margin-left: auto;
        font-weight: var(--weight-medium);
      }
    `,
  ],
})
export class PickerFieldComponent {
  @Input({ required: true }) label!: string;
  @Input() title?: string;
  @Input() placeholder = 'Choose';
  /** Trailing text instead of the chevron (e.g. "Switch" on the workspace row). */
  @Input() actionLabel?: string;
  @Input() options: PickOption[] = [];
  @Input() value = '';
  /** Adds a "nothing" choice; picking it sets the value to ''. */
  @Input() noneLabel?: string;
  @Output() readonly valueChange = new EventEmitter<string>();

  private readonly picker = inject(PickerService);

  get selected(): PickOption | undefined {
    return this.options.find((o) => o.id === this.value);
  }

  async open(): Promise<void> {
    const id = await this.picker.pick({
      title: this.title ?? this.label,
      options: this.options,
      selectedId: this.value || null,
      none: this.noneLabel ? { label: this.noneLabel, icon: 'circle-dashed' } : undefined,
    });
    if (id === undefined) return;
    this.value = id ?? '';
    this.valueChange.emit(this.value);
  }
}

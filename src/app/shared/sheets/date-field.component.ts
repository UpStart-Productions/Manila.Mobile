import { Component, EventEmitter, Input, Output, inject } from '@angular/core';
import { LucideAngularModule } from 'lucide-angular';
import { DatePickerService } from './date-picker.service';
import { formatIsoDateLabel } from '../calendar/calendar-dates';

/** Form row that opens the shared date bottom sheet (replaces ion-input type="date"). */
@Component({
  selector: 'app-date-field',
  imports: [LucideAngularModule],
  host: {
    class: 'manila-field manila-field--row picker-field',
    role: 'button',
    tabindex: '0',
    '(click)': 'open()',
  },
  template: `
    <span class="manila-field__label">{{ label }}</span>
    <span class="picker-field__value t-body t-ellipsis" [class.t-faint]="!value">{{ value ? format(value) : placeholder }}</span>
    <i-lucide name="chevron-right" [size]="18" class="t-faint"></i-lucide>
  `,
  styles: [
    `
      /* Row layout: theme picker-field grid. */
      :host {
        -webkit-tap-highlight-color: transparent;
      }
    `,
  ],
})
export class DateFieldComponent {
  @Input({ required: true }) label!: string;
  @Input() placeholder = 'Choose date';
  @Input() value = '';
  /** Lets the sheet offer "Remove date" (task due dates). */
  @Input() allowRemove = false;
  @Output() readonly valueChange = new EventEmitter<string>();

  readonly format = formatIsoDateLabel;

  private readonly dates = inject(DatePickerService);

  async open(): Promise<void> {
    const next = await this.dates.pick(this.value || null, { allowRemove: this.allowRemove });
    if (next === undefined) return;
    this.value = next ?? '';
    this.valueChange.emit(this.value);
  }
}
import { Component, Input, forwardRef, signal } from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import { IonInput } from '@ionic/angular/standalone';
import { formatMoneyAmount, parseMoneyDraft, roundMoney, sanitizeMoneyDraft } from '../../core/form-formats';

/** Dollar amount (same mask rules as Manila admin money-input). Emits number | null. */
@Component({
  selector: 'app-currency-input',
  imports: [IonInput],
  providers: [
    {
      provide: NG_VALUE_ACCESSOR,
      useExisting: forwardRef(() => CurrencyInputComponent),
      multi: true,
    },
  ],
  host: { class: 'manila-currency-input' },
  template: `
    <span class="manila-currency-input__prefix t-body t-secondary" aria-hidden="true">$</span>
    <ion-input
      type="text"
      inputmode="decimal"
      autocomplete="off"
      [placeholder]="placeholder"
      [disabled]="formDisabled"
      [class]="inputClass + ' t-numeric'"
      [value]="shown()"
      (ionFocus)="onFocus()"
      (ionInput)="onInput($event)"
      (ionBlur)="onBlur()"
    ></ion-input>
  `,
})
export class CurrencyInputComponent implements ControlValueAccessor {
  @Input() placeholder = '0.00';
  @Input() inputClass = '';
  @Input() min = 0;
  @Input() max?: number;
  @Input() maxFractionDigits = 2;

  readonly shown = signal('');
  private stored: number | null = null;
  private editing = signal(false);
  private draft = signal('');
  formDisabled = false;

  private onChange: (v: number | null) => void = () => {};
  private onTouched: () => void = () => {};

  writeValue(v: number | null): void {
    this.stored = v == null || Number.isNaN(Number(v)) ? null : roundMoney(Number(v), this.maxFractionDigits);
    if (!this.editing()) {
      this.shown.set(this.stored == null ? '' : formatMoneyAmount(this.stored, this.maxFractionDigits));
    }
  }

  registerOnChange(fn: (v: number | null) => void): void {
    this.onChange = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }

  setDisabledState(isDisabled: boolean): void {
    this.formDisabled = isDisabled;
  }

  onFocus(): void {
    this.editing.set(true);
    this.draft.set(this.stored == null ? '' : formatMoneyAmount(this.stored, this.maxFractionDigits));
    this.shown.set(this.draft());
  }

  onInput(ev: Event): void {
    if (!this.editing()) return;
    const next = sanitizeMoneyDraft((ev as CustomEvent<{ value?: string }>).detail?.value ?? '', this.maxFractionDigits);
    this.draft.set(next);
    this.shown.set(next);
  }

  onBlur(): void {
    const next = parseMoneyDraft(this.draft(), {
      min: this.min,
      max: this.max,
      maxFractionDigits: this.maxFractionDigits,
    });
    this.stored = next;
    this.editing.set(false);
    this.draft.set('');
    this.shown.set(next == null ? '' : formatMoneyAmount(next, this.maxFractionDigits));
    this.onChange(next);
    this.onTouched();
  }
}
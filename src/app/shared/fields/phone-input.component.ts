import { Component, Input, forwardRef, signal } from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import { IonInput } from '@ionic/angular/standalone';
import { formatPhoneDigits, phoneDigits } from '../../core/form-formats';

/** US phone entry for ion forms; value is (503) 555-1234 when complete. */
@Component({
  selector: 'app-phone-input',
  imports: [IonInput],
  providers: [
    {
      provide: NG_VALUE_ACCESSOR,
      useExisting: forwardRef(() => PhoneInputComponent),
      multi: true,
    },
  ],
  template: `
    <ion-input
      type="tel"
      inputmode="tel"
      autocomplete="tel"
      [placeholder]="placeholder"
      [disabled]="formDisabled"
      [value]="display()"
      (ionInput)="onInput($event)"
      (ionBlur)="onBlur()"
    ></ion-input>
    @if (touched() && phoneDigits(display()).length > 0 && phoneDigits(display()).length < 10) {
      <p class="manila-field-hint t-caption t-danger">Enter a 10-digit phone number</p>
    }
  `,
})
export class PhoneInputComponent implements ControlValueAccessor {
  @Input() placeholder = '(555) 555-5555';

  protected readonly phoneDigits = phoneDigits;
  readonly display = signal('');
  readonly touched = signal(false);
  formDisabled = false;

  private onChange: (v: string) => void = () => {};
  private onTouched: () => void = () => {};

  writeValue(v: string | null): void {
    const d = phoneDigits(String(v ?? ''));
    this.display.set(d ? formatPhoneDigits(d) : '');
  }

  registerOnChange(fn: (v: string) => void): void {
    this.onChange = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }

  setDisabledState(isDisabled: boolean): void {
    this.formDisabled = isDisabled;
  }

  onInput(ev: Event): void {
    const value = (ev as CustomEvent<{ value?: string }>).detail?.value ?? '';
    const before = this.display();
    let raw = value;
    if (raw.length < before.length && phoneDigits(raw) === phoneDigits(before)) {
      raw = raw.replace(/\d(\D*)$/, '$1');
    }
    const formatted = formatPhoneDigits(phoneDigits(raw));
    this.display.set(formatted);
    this.onChange(formatted);
  }

  onBlur(): void {
    this.touched.set(true);
    this.onTouched();
    const d = phoneDigits(this.display());
    if (d.length === 10) {
      const formatted = formatPhoneDigits(d);
      this.display.set(formatted);
      this.onChange(formatted);
    }
  }
}
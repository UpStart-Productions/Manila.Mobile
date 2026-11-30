import { Component, Input, forwardRef, signal } from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import { IonInput } from '@ionic/angular/standalone';
import { emailProblem, normalizeEmail } from '../../core/form-formats';

/** Email: trim and lowercase on blur; optional hint when format is wrong. */
@Component({
  selector: 'app-email-input',
  imports: [IonInput],
  providers: [
    {
      provide: NG_VALUE_ACCESSOR,
      useExisting: forwardRef(() => EmailInputComponent),
      multi: true,
    },
  ],
  template: `
    <ion-input
      type="email"
      inputmode="email"
      autocomplete="email"
      [placeholder]="placeholder"
      [disabled]="formDisabled"
      autocapitalize="off"
      [value]="display()"
      (ionInput)="onInput($event)"
      (ionBlur)="onBlur()"
    ></ion-input>
    @if (touched() && hint()) {
      <p class="manila-field-hint t-caption t-danger">{{ hint() }}</p>
    }
  `,
})
export class EmailInputComponent implements ControlValueAccessor {
  @Input() placeholder = 'name@company.com';

  readonly display = signal('');
  readonly touched = signal(false);
  readonly hint = signal<string | null>(null);
  formDisabled = false;

  private onChange: (v: string) => void = () => {};
  private onTouched: () => void = () => {};

  writeValue(v: string | null): void {
    this.display.set(v ?? '');
    this.hint.set(null);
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
    const v = (ev as CustomEvent<{ value?: string }>).detail?.value ?? '';
    this.display.set(v);
    this.hint.set(null);
    this.onChange(v);
  }

  onBlur(): void {
    this.touched.set(true);
    this.onTouched();
    const normalized = normalizeEmail(this.display());
    this.display.set(normalized);
    this.hint.set(emailProblem(normalized));
    this.onChange(normalized);
  }
}
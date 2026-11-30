import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import {
  IonButton,
  IonButtons,
  IonContent,
  IonHeader,
  IonInput,
  IonSpinner,
  IonTextarea,
  IonTitle,
  IonToolbar,
  ModalController,
  ToastController,
} from '@ionic/angular/standalone';
import { LucideAngularModule } from 'lucide-angular';
import { AccountsService } from '../../core/accounts.service';
import { Account } from '../../core/models';
import { US_STATES } from '../../core/us-states';
import { apiErrorMessage } from '../../shared/initials';
import { PickerFieldComponent } from '../../shared/sheets/picker-field.component';
import { PickOption } from '../../shared/sheets/picker-sheet.component';
import { EmailInputComponent } from '../../shared/fields/email-input.component';
import { PhoneInputComponent } from '../../shared/fields/phone-input.component';
import { emailProblem, normalizeEmail, phoneForSave, phoneProblem } from '../../core/form-formats';

/** New account (modal); fields align with POST /clients. */
@Component({
  selector: 'app-account-form',
  imports: [
    FormsModule,
    LucideAngularModule,
    IonHeader,
    IonToolbar,
    IonTitle,
    IonButtons,
    IonButton,
    IonContent,
    IonInput,
    IonTextarea,
    IonSpinner,
    PickerFieldComponent,
    PhoneInputComponent,
    EmailInputComponent,
  ],
  template: `
    <ion-header class="manila-surface">
      <ion-toolbar>
        <ion-title>New account</ion-title>
        <ion-buttons slot="end">
          <ion-button (click)="cancel()" aria-label="Close"><i-lucide name="x" [size]="24"></i-lucide></ion-button>
        </ion-buttons>
      </ion-toolbar>
    </ion-header>
    <ion-content class="manila-list-content">
      <div class="manila-card manila-form">
        <label class="manila-field">
          <span class="manila-field__label">Name<span class="manila-required-dot" aria-hidden="true"></span></span>
          <ion-input name="accountName" [(ngModel)]="name" autocapitalize="words" required></ion-input>
        </label>
        <label class="manila-field">
          <span class="manila-field__label">Address</span>
          <ion-input [(ngModel)]="address" autocapitalize="words"></ion-input>
        </label>
        <label class="manila-field">
          <span class="manila-field__label">City</span>
          <ion-input [(ngModel)]="city" autocapitalize="words"></ion-input>
        </label>
        <app-picker-field
          label="State"
          placeholder="Select state"
          noneLabel="None"
          [options]="stateOptions"
          [value]="state"
          (valueChange)="state = $event"
        ></app-picker-field>
        <label class="manila-field">
          <span class="manila-field__label">Zip code</span>
          <ion-input [(ngModel)]="zip" inputmode="numeric"></ion-input>
        </label>
        <label class="manila-field">
          <span class="manila-field__label">Phone</span>
          <app-phone-input [(ngModel)]="phone" name="phone"></app-phone-input>
        </label>
        <label class="manila-field">
          <span class="manila-field__label">Email</span>
          <app-email-input [(ngModel)]="email" name="email"></app-email-input>
        </label>
        <label class="manila-field">
          <span class="manila-field__label">Website</span>
          <ion-input type="url" [(ngModel)]="website" placeholder="https://" autocapitalize="off"></ion-input>
        </label>
        <label class="manila-field">
          <span class="manila-field__label">LinkedIn</span>
          <ion-input type="url" [(ngModel)]="linkedInUrl" placeholder="https://linkedin.com/company/…" autocapitalize="off"></ion-input>
        </label>
        <div class="manila-field">
          <span class="manila-field__label">Notes</span>
          <ion-textarea [(ngModel)]="notes" [autoGrow]="true" [rows]="3" autocapitalize="sentences"></ion-textarea>
        </div>
      </div>
      @if (error()) {
        <p class="manila-error">{{ error() }}</p>
      }
      <div class="manila-page-pad manila-form-actions">
        <ion-button expand="block" [disabled]="saving() || !canSave()" (click)="save()">
          @if (saving()) {
            <ion-spinner name="crescent"></ion-spinner>
          } @else {
            Save account
          }
        </ion-button>
      </div>
    </ion-content>
  `,
})
export class AccountFormSheet {
  private readonly accounts = inject(AccountsService);
  private readonly modal = inject(ModalController);
  private readonly toasts = inject(ToastController);

  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly stateOptions: PickOption[] = US_STATES.map((s) => ({ id: s.code, label: s.name }));

  name = '';
  address = '';
  city = '';
  state = '';
  zip = '';
  phone = '';
  email = '';
  website = '';
  linkedInUrl = '';
  notes = '';

  cancel(): void {
    void this.modal.dismiss(null, 'cancel');
  }

  canSave(): boolean {
    return !!this.name.trim();
  }

  async save(): Promise<void> {
    const n = this.name.trim();
    if (!n || this.saving()) return;
    const emailErr = emailProblem(this.email);
    const phoneErr = phoneProblem(this.phone);
    if (emailErr || phoneErr) {
      this.error.set(emailErr ?? phoneErr);
      return;
    }
    this.saving.set(true);
    this.error.set(null);
    const opt = (v: string) => v.trim() || undefined;
    try {
      const created = await firstValueFrom(
        this.accounts.create({
          name: n,
          journey: 'NONE',
          email: normalizeEmail(this.email) || undefined,
          phone: phoneForSave(this.phone),
          address: opt(this.address),
          city: opt(this.city),
          state: opt(this.state),
          zip: opt(this.zip),
          website: opt(this.website),
          linkedInUrl: opt(this.linkedInUrl),
          notes: opt(this.notes),
        }),
      );
      void this.modal.dismiss(created, 'save');
    } catch (err) {
      this.error.set(apiErrorMessage(err, 'this account'));
      const t = await this.toasts.create({
        message: this.error() ?? 'Could not save.',
        duration: 2600,
        position: 'top',
        color: 'danger',
      });
      await t.present();
    } finally {
      this.saving.set(false);
    }
  }
}
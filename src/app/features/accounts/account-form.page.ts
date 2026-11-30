import { Component, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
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
  ToastController,
} from '@ionic/angular/standalone';
import { LucideAngularModule } from 'lucide-angular';
import { AccountsService } from '../../core/accounts.service';
import { US_STATES } from '../../core/us-states';
import { PickerService } from '../../shared/sheets/picker.service';
import { apiErrorMessage } from '../../shared/initials';
import { leaveDrillIn } from '../../core/nav';

/** New account — fields align with POST /clients (CreateClientDto). */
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
    <ion-content class="manila-surface manila-list-content">
      <div class="manila-page-pad">
        <label class="manila-boxed-field">
          <span class="manila-label"
            >Name<span class="manila-required-dot" aria-hidden="true"></span
          ></span>
          <div class="manila-input-box">
            <ion-input name="accountName" [(ngModel)]="name" autocapitalize="words" required></ion-input>
          </div>
        </label>
        <label class="manila-boxed-field">
          <span class="manila-label">Address</span>
          <div class="manila-input-box">
            <ion-input [(ngModel)]="address" autocapitalize="words"></ion-input>
          </div>
        </label>
        <label class="manila-boxed-field">
          <span class="manila-label">City</span>
          <div class="manila-input-box">
            <ion-input [(ngModel)]="city" autocapitalize="words"></ion-input>
          </div>
        </label>
        <label class="manila-boxed-field">
          <span class="manila-label">State</span>
          <button type="button" class="manila-input-box manila-input-box--pick" (click)="pickState()">
            <span class="t-body t-ellipsis" [class.t-faint]="!state">{{ stateDisplay() }}</span>
            <i-lucide name="chevrons-up-down" [size]="18" class="t-faint"></i-lucide>
          </button>
        </label>
        <label class="manila-boxed-field">
          <span class="manila-label">Zip code</span>
          <div class="manila-input-box">
            <ion-input [(ngModel)]="zip" inputmode="numeric"></ion-input>
          </div>
        </label>
        <label class="manila-boxed-field">
          <span class="manila-label">Phone</span>
          <div class="manila-input-box">
            <ion-input type="tel" inputmode="tel" [(ngModel)]="phone" autocomplete="tel"></ion-input>
          </div>
        </label>
        <label class="manila-boxed-field">
          <span class="manila-label">Email</span>
          <div class="manila-input-box">
            <ion-input type="email" inputmode="email" [(ngModel)]="email" autocomplete="email" autocapitalize="off"></ion-input>
          </div>
        </label>
        <label class="manila-boxed-field">
          <span class="manila-label">Website</span>
          <div class="manila-input-box">
            <ion-input type="url" [(ngModel)]="website" placeholder="https://" autocapitalize="off"></ion-input>
          </div>
        </label>
        <label class="manila-boxed-field">
          <span class="manila-label">LinkedIn</span>
          <div class="manila-input-box">
            <ion-input type="url" [(ngModel)]="linkedInUrl" placeholder="https://linkedin.com/company/…" autocapitalize="off"></ion-input>
          </div>
        </label>
        <label class="manila-boxed-field">
          <span class="manila-label">Notes</span>
          <div class="manila-input-box">
            <ion-textarea [(ngModel)]="notes" [autoGrow]="true" [rows]="3" autocapitalize="sentences"></ion-textarea>
          </div>
        </label>
      </div>
      @if (error()) {
        <p class="manila-error">{{ error() }}</p>
      }
      <div class="manila-page-pad manila-form-actions">
        <ion-button expand="block" [disabled]="saving() || !canSave()" (click)="save()">
          @if (saving()) {
            <ion-spinner name="crescent"></ion-spinner>
          } @else {
            Save
          }
        </ion-button>
      </div>
    </ion-content>
  `,
})
export class AccountFormPage {
  private readonly accounts = inject(AccountsService);
  private readonly router = inject(Router);
  private readonly toasts = inject(ToastController);
  private readonly picker = inject(PickerService);

  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly stateOptions = US_STATES.map((s) => ({ id: s.code, label: s.name }));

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
    void leaveDrillIn(this.router, '/tabs/accounts');
  }

  canSave(): boolean {
    return !!this.name.trim();
  }

  stateDisplay(): string {
    return US_STATES.find((s) => s.code === this.state)?.name ?? 'Select state';
  }

  async pickState(): Promise<void> {
    const id = await this.picker.pick({
      title: 'State',
      options: this.stateOptions,
      selectedId: this.state || null,
    });
    if (id !== undefined) this.state = id ?? '';
  }

  async save(): Promise<void> {
    const n = this.name.trim();
    if (!n || this.saving()) return;
    this.saving.set(true);
    this.error.set(null);
    const opt = (v: string) => v.trim() || undefined;
    try {
      const created = await firstValueFrom(
        this.accounts.create({
          name: n,
          journey: 'NONE',
          email: opt(this.email),
          phone: opt(this.phone),
          address: opt(this.address),
          city: opt(this.city),
          state: opt(this.state),
          zip: opt(this.zip),
          website: opt(this.website),
          linkedInUrl: opt(this.linkedInUrl),
          notes: opt(this.notes),
        }),
      );
      await leaveDrillIn(this.router, `/tabs/accounts/${created.id}`);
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
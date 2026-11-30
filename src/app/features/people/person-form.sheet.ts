import { Component, Input, OnInit, inject, signal } from '@angular/core';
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
import { PeopleService } from '../../core/people.service';
import { Contact } from '../../core/models';
import { apiErrorMessage } from '../../shared/initials';
import { EmailInputComponent } from '../../shared/fields/email-input.component';
import { PhoneInputComponent } from '../../shared/fields/phone-input.component';
import { emailProblem, normalizeEmail, phoneForSave, phoneProblem } from '../../core/form-formats';

/** Add or edit a contact (same fields as Manila web). */
@Component({
  selector: 'app-person-form',
  imports: [
    FormsModule,
    LucideAngularModule,
    IonHeader,
    IonToolbar,
    IonButtons,
    IonButton,
    IonTitle,
    IonContent,
    IonInput,
    IonTextarea,
    IonSpinner,
    PhoneInputComponent,
    EmailInputComponent,
  ],
  template: `
    <ion-header class="manila-surface">
      <ion-toolbar>
        <ion-title>{{ contactId ? 'Edit person' : 'New person' }}</ion-title>
        <ion-buttons slot="end">
          <ion-button (click)="cancel()" aria-label="Close"><i-lucide name="x" [size]="24"></i-lucide></ion-button>
        </ion-buttons>
      </ion-toolbar>
    </ion-header>
    <ion-content class="manila-list-content">
      <div class="manila-card manila-form">
        <label class="manila-field">
          <span class="manila-field__label">First name<span class="manila-required-dot" aria-hidden="true"></span></span>
          <ion-input [(ngModel)]="firstName" autocapitalize="words" required></ion-input>
        </label>
        <label class="manila-field">
          <span class="manila-field__label">Last name</span>
          <ion-input [(ngModel)]="lastName" autocapitalize="words"></ion-input>
        </label>
        <label class="manila-field">
          <span class="manila-field__label">Email</span>
          <app-email-input [(ngModel)]="email" name="email"></app-email-input>
        </label>
        <label class="manila-field">
          <span class="manila-field__label">Phone</span>
          <app-phone-input [(ngModel)]="phone" name="phone"></app-phone-input>
        </label>
        <label class="manila-field">
          <span class="manila-field__label">Title</span>
          <ion-input [(ngModel)]="title" autocapitalize="words"></ion-input>
        </label>
        <label class="manila-field">
          <span class="manila-field__label">LinkedIn</span>
          <ion-input type="url" [(ngModel)]="linkedInUrl" autocapitalize="off"></ion-input>
        </label>
        <label class="manila-field">
          <span class="manila-field__label">Website</span>
          <ion-input type="url" [(ngModel)]="personalUrl" autocapitalize="off"></ion-input>
        </label>
        <div class="manila-field">
          <span class="manila-field__label">Notes</span>
          <ion-textarea [(ngModel)]="notes" [autoGrow]="true" [rows]="2" autocapitalize="sentences"></ion-textarea>
        </div>
      </div>
      @if (error()) {
        <p class="manila-error">{{ error() }}</p>
      }
      <div class="manila-page-pad manila-form-actions">
        <ion-button expand="block" [disabled]="saving() || !firstName.trim()" (click)="save()">
          @if (saving()) {
            <ion-spinner name="crescent"></ion-spinner>
          } @else {
            Save person
          }
        </ion-button>
      </div>
    </ion-content>
  `,
})
export class PersonFormSheet implements OnInit {
  @Input() contactId?: string;

  private readonly people = inject(PeopleService);
  private readonly modal = inject(ModalController);
  private readonly toasts = inject(ToastController);

  readonly saving = signal(false);
  readonly error = signal<string | null>(null);

  firstName = '';
  lastName = '';
  email = '';
  phone = '';
  title = '';
  linkedInUrl = '';
  personalUrl = '';
  notes = '';
  private originalPrimaryEmail: string | null = null;

  ngOnInit(): void {
    if (this.contactId) void this.load();
  }

  cancel(): void {
    void this.modal.dismiss(null, 'cancel');
  }

  async save(): Promise<void> {
    const first = this.firstName.trim();
    if (!first || this.saving()) return;
    const emailErr = emailProblem(this.email);
    const phoneErr = phoneProblem(this.phone);
    if (emailErr || phoneErr) {
      this.error.set(emailErr ?? phoneErr);
      return;
    }
    this.saving.set(true);
    this.error.set(null);
    const payload = {
      firstName: first,
      lastName: this.lastName.trim() || undefined,
      phone: phoneForSave(this.phone),
      title: this.title.trim() || undefined,
      linkedInUrl: this.linkedInUrl.trim() || undefined,
      personalUrl: this.personalUrl.trim() || undefined,
      notes: this.notes.trim() || undefined,
    };
    const email = normalizeEmail(this.email);
    try {
      let saved: Contact;
      if (this.contactId) {
        saved = await firstValueFrom(this.people.update(this.contactId, payload));
        if (email && email !== this.originalPrimaryEmail) {
          saved = await firstValueFrom(this.people.addEmail(this.contactId, email, true));
        }
      } else {
        saved = await firstValueFrom(
          this.people.create({
            ...payload,
            email: email || undefined,
          }),
        );
      }
      void this.modal.dismiss(saved, 'save');
    } catch (err) {
      this.error.set(apiErrorMessage(err, 'this person'));
      const t = await this.toasts.create({ message: this.error() ?? 'Could not save.', duration: 2600, position: 'top', color: 'danger' });
      await t.present();
    } finally {
      this.saving.set(false);
    }
  }

  private async load(): Promise<void> {
    try {
      const c = await firstValueFrom(this.people.get(this.contactId!));
      this.firstName = c.firstName;
      this.lastName = c.lastName ?? '';
      this.phone = c.phone ?? '';
      this.title = c.title ?? '';
      this.linkedInUrl = c.linkedInUrl ?? '';
      this.personalUrl = c.personalUrl ?? '';
      this.notes = c.notes ?? '';
      this.originalPrimaryEmail = c.emails.find((e) => e.isPrimary)?.email ?? c.emails[0]?.email ?? null;
      this.email = this.originalPrimaryEmail ?? '';
    } catch (err) {
      this.error.set(apiErrorMessage(err, 'this person'));
    }
  }
}
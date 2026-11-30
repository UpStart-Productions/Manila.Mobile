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
    <ion-content class="manila-surface manila-list-content">
      <div class="manila-page-pad">
        <label class="manila-boxed-field">
          <span class="manila-label"
            >First name<span class="manila-required-dot" aria-hidden="true"></span
          ></span>
          <div class="manila-input-box">
            <ion-input [(ngModel)]="firstName" autocapitalize="words" required></ion-input>
          </div>
        </label>
        <label class="manila-boxed-field">
          <span class="manila-label">Last name</span>
          <div class="manila-input-box">
            <ion-input [(ngModel)]="lastName" autocapitalize="words"></ion-input>
          </div>
        </label>
        <label class="manila-boxed-field">
          <span class="manila-label">Email</span>
          <div class="manila-input-box">
            <ion-input type="email" inputmode="email" [(ngModel)]="email" autocomplete="email" autocapitalize="off"></ion-input>
          </div>
        </label>
        <label class="manila-boxed-field">
          <span class="manila-label">Phone</span>
          <div class="manila-input-box">
            <ion-input type="tel" inputmode="tel" [(ngModel)]="phone" autocomplete="tel"></ion-input>
          </div>
        </label>
        <label class="manila-boxed-field">
          <span class="manila-label">Title</span>
          <div class="manila-input-box">
            <ion-input [(ngModel)]="title" autocapitalize="words"></ion-input>
          </div>
        </label>
        <label class="manila-boxed-field">
          <span class="manila-label">LinkedIn</span>
          <div class="manila-input-box">
            <ion-input type="url" [(ngModel)]="linkedInUrl" autocapitalize="off"></ion-input>
          </div>
        </label>
        <label class="manila-boxed-field">
          <span class="manila-label">Website</span>
          <div class="manila-input-box">
            <ion-input type="url" [(ngModel)]="personalUrl" autocapitalize="off"></ion-input>
          </div>
        </label>
        <label class="manila-boxed-field">
          <span class="manila-label">Notes</span>
          <div class="manila-input-box">
            <ion-textarea [(ngModel)]="notes" [autoGrow]="true" [rows]="2" autocapitalize="sentences"></ion-textarea>
          </div>
        </label>
      </div>
      @if (error()) {
        <p class="manila-error">{{ error() }}</p>
      }
      <div class="manila-page-pad manila-form-actions">
        <ion-button expand="block" [disabled]="saving() || !firstName.trim()" (click)="save()">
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
    this.saving.set(true);
    this.error.set(null);
    const payload = {
      firstName: first,
      lastName: this.lastName.trim() || undefined,
      phone: this.phone.trim() || undefined,
      title: this.title.trim() || undefined,
      linkedInUrl: this.linkedInUrl.trim() || undefined,
      personalUrl: this.personalUrl.trim() || undefined,
      notes: this.notes.trim() || undefined,
    };
    const email = this.email.trim();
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
import { Component, Input, computed, inject } from '@angular/core';
import {
  IonButton,
  IonButtons,
  IonContent,
  IonHeader,
  IonTitle,
  IonToolbar,
  ModalController,
} from '@ionic/angular/standalone';
import { LucideAngularModule } from 'lucide-angular';
import { Booking } from '../../core/models';
import { formatBookingWhen, bookingOrganization } from './bookings.util';
import { RichContentComponent } from '../../shared/rich-text/rich-content.component';

@Component({
  selector: 'app-booking-detail-sheet',
  imports: [LucideAngularModule, RichContentComponent, IonHeader, IonToolbar, IonButtons, IonButton, IonTitle, IonContent],
  template: `
    <ion-header class="manila-surface">
      <ion-toolbar>
        <ion-buttons slot="start">
          <ion-button (click)="close()" aria-label="Close"><i-lucide name="x" [size]="24"></i-lucide></ion-button>
        </ion-buttons>
        <ion-title>{{ booking.guestName }}</ion-title>
      </ion-toolbar>
    </ion-header>
    <ion-content class="manila-surface booking-sheet-content">
      <div class="booking-sheet-hero">
        <p class="t-heading" [class.t-accent]="isUpcoming()">{{ formatBookingWhen(booking.startAt) }}</p>
        @if (booking.status === 'CANCELLED') {
          <span class="manila-chip manila-chip--muted">Cancelled</span>
        } @else if (isUpcoming()) {
          <span class="manila-chip manila-chip--outline">Upcoming</span>
        }
      </div>
      <div class="manila-chip-row booking-sheet-chips">
        <a class="manila-chip" [href]="'mailto:' + booking.guestEmail"><i-lucide name="mail" [size]="14"></i-lucide>Email</a>
      </div>
      <div class="booking-sheet-details">
        @if (booking.bookingType?.name) {
          <div class="booking-sheet-line">
            <i-lucide name="calendar-check" [size]="16"></i-lucide>
            <span class="t-body">{{ booking.bookingType!.name }}</span>
          </div>
        }
        @if (organization(); as org) {
          <div class="booking-sheet-line">
            <i-lucide name="building-2" [size]="16"></i-lucide>
            <span class="t-body t-ellipsis">{{ org }}</span>
          </div>
        }
        <div class="booking-sheet-line">
          <i-lucide name="mail" [size]="16"></i-lucide>
          <a class="t-body t-ellipsis" [href]="'mailto:' + booking.guestEmail">{{ booking.guestEmail }}</a>
        </div>
        @if (booking.guestMessage) {
          <app-rich-content class="booking-sheet-notes" [content]="booking.guestMessage" klass="t-body t-muted" />
        }
      </div>
    </ion-content>
  `,
  styles: [
    `
      .booking-sheet-content {
        --padding-bottom: calc(var(--space-4) + var(--ion-safe-area-bottom, 0px));
      }
      .booking-sheet-hero {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: var(--space-2);
        padding: var(--space-3) var(--space-5) var(--space-2);
        text-align: center;
      }
      .booking-sheet-chips {
        justify-content: center;
        padding: 0 var(--space-5) var(--space-3);
      }
      .booking-sheet-details {
        display: flex;
        flex-direction: column;
        gap: var(--space-1);
        padding: 0 var(--space-5) var(--space-4);
      }
      .booking-sheet-line {
        display: flex;
        align-items: center;
        gap: var(--space-3);
        min-height: var(--size-control);
        padding: var(--space-1) 0;
        color: var(--manila-navy);

        > i-lucide {
          flex: 0 0 auto;
          color: var(--manila-text-muted);
        }

        a {
          color: inherit;
          text-decoration: none;
        }
      }
      .booking-sheet-notes {
        margin: var(--space-2) 0 0;
        padding: var(--space-2) 0 0;
        border-top: 1px solid var(--manila-border);
      }
    `,
  ],
})
export class BookingDetailSheet {
  @Input({ required: true }) booking!: Booking;

  private readonly modal = inject(ModalController);

  readonly formatBookingWhen = formatBookingWhen;

  readonly organization = computed(() => bookingOrganization(this.booking));

  isUpcoming(): boolean {
    return this.booking.status === 'CONFIRMED' && new Date(this.booking.startAt).getTime() >= Date.now();
  }

  close(): void {
    void this.modal.dismiss();
  }
}
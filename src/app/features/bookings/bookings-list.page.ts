import { Component, computed, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import {
  IonContent,
  IonSearchbar,
  IonRefresher,
  IonRefresherContent,
  IonList,
  IonItem,
  IonLabel,
  RefresherCustomEvent,
} from '@ionic/angular/standalone';
import { LucideAngularModule } from 'lucide-angular';
import { DetailHeaderComponent } from '../../shared/detail-header.component';
import { BookingsService } from '../../core/bookings.service';
import { Booking } from '../../core/models';
import { apiErrorMessage, initials } from '../../shared/initials';
import { SkeletonListComponent } from '../../shared/skeleton-list.component';
import { BookingSheetService } from '../../shared/sheets/booking-sheet.service';
import {
  bookingOrganization,
  formatBookingTime,
  formatBookingWhen,
  isUpcomingBooking,
} from './bookings.util';

@Component({
  selector: 'app-bookings-list',
  templateUrl: 'bookings-list.page.html',
  styleUrls: ['bookings-list.page.scss'],
  imports: [
    LucideAngularModule,
    DetailHeaderComponent,
    IonContent,
    IonSearchbar,
    IonRefresher,
    IonRefresherContent,
    IonList,
    IonItem,
    IonLabel,
    SkeletonListComponent,
  ],
})
export class BookingsListPage {
  readonly initials = initials;
  readonly formatBookingWhen = formatBookingWhen;
  readonly formatBookingTime = formatBookingTime;
  readonly bookingOrganization = bookingOrganization;

  readonly bookings = signal<Booking[]>([]);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly query = signal('');

  private readonly filtered = computed(() => {
    const q = this.query().trim().toLowerCase();
    if (!q) return this.bookings();
    return this.bookings().filter((b) => {
      const org = bookingOrganization(b) ?? '';
      return (
        b.guestName.toLowerCase().includes(q) ||
        b.guestEmail.toLowerCase().includes(q) ||
        org.toLowerCase().includes(q) ||
        (b.bookingType?.name ?? '').toLowerCase().includes(q)
      );
    });
  });

  readonly upcoming = computed(() =>
    this.filtered()
      .filter((b) => isUpcomingBooking(b))
      .sort((a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime()),
  );

  readonly past = computed(() =>
    this.filtered()
      .filter((b) => !isUpcomingBooking(b))
      .sort((a, b) => new Date(b.startAt).getTime() - new Date(a.startAt).getTime()),
  );

  constructor(
    private readonly bookingsService: BookingsService,
    private readonly bookingSheets: BookingSheetService,
  ) {
    void this.load();
  }

  subtitle(b: Booking): string {
    const parts = [b.bookingType?.name, bookingOrganization(b)].filter(Boolean);
    return parts.join(' · ');
  }

  openBooking(b: Booking): void {
    void this.bookingSheets.open(b);
  }

  async refresh(event: RefresherCustomEvent): Promise<void> {
    await this.load(false);
    await event.target.complete();
  }

  private async load(showSkeleton = true): Promise<void> {
    if (showSkeleton) this.loading.set(true);
    try {
      this.bookings.set(await firstValueFrom(this.bookingsService.list()));
      this.error.set(null);
    } catch (err) {
      this.error.set(apiErrorMessage(err, 'bookings'));
    } finally {
      this.loading.set(false);
    }
  }
}
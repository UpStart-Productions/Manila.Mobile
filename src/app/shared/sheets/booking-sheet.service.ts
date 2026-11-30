import { Injectable, inject } from '@angular/core';
import { ModalController } from '@ionic/angular/standalone';
import { Booking } from '../../core/models';
import { bottomSheet } from './bottom-sheet';

@Injectable({ providedIn: 'root' })
export class BookingSheetService {
  private readonly modals = inject(ModalController);

  async open(booking: Booking): Promise<void> {
    const { BookingDetailSheet } = await import('../../features/bookings/booking-detail.sheet');
    const modal = await this.modals.create({
      component: BookingDetailSheet,
      componentProps: { booking },
      ...bottomSheet({ height: 0.5 }),
    });
    await modal.present();
  }
}
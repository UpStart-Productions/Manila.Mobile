import { Injectable, inject } from '@angular/core';
import { ModalController } from '@ionic/angular/standalone';
import { bottomSheet, blurOnClose } from '../sheets/bottom-sheet';
import type { CalendarPickOptions, CalendarPurpose } from './calendar.types';

/** One entry point for every calendar bottom sheet. */
@Injectable({ providedIn: 'root' })
export class CalendarService {
  private readonly modals = inject(ModalController);

  /**
   * Resolves with yyyy-mm-dd, null when removed (due dates only), or undefined when cancelled.
   */
  async pick(opts: CalendarPickOptions = {}): Promise<string | null | undefined> {
    const purpose: CalendarPurpose = opts.purpose ?? 'due';
    const rental = opts.rental ?? false;
    const tapSelect = opts.tapSelect ?? purpose === 'week';
    const pickWeek = rental && (opts.pickWeek ?? !!opts.tapSelect);

    const { ManilaCalendarSheet } = await import('./manila-calendar.sheet');
    const modal = await this.modals.create({
      component: ManilaCalendarSheet,
      componentProps: {
        rental,
        pickWeek,
        value: opts.value ?? null,
        purpose,
        allowRemove: !rental && purpose === 'due' ? (opts.allowRemove ?? !!opts.value) : false,
        quickPicks: !rental && purpose === 'due' ? (opts.quickPicks ?? true) : false,
        tapSelect: !rental && tapSelect,
      },
      ...bottomSheet({ height: rental ? (pickWeek ? 0.78 : 0.92) : 'auto' }),
    });
    blurOnClose(modal);
    await modal.present();
    const { data, role } = await modal.onDidDismiss<{ value?: string | null; date?: string }>();
    if (role === 'pick') return data?.date;
    if (role === 'select') return data?.value ?? null;
    return undefined;
  }
}
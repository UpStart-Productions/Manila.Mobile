import { Injectable, inject } from '@angular/core';
import { ModalController } from '@ionic/angular/standalone';
import { bottomSheet } from './bottom-sheet';

/** Opens the shared date sheet. Resolves with yyyy-mm-dd, null when the date is removed, or undefined when cancelled. */
@Injectable({ providedIn: 'root' })
export class DatePickerService {
  private readonly modals = inject(ModalController);

  async pick(value: string | null | undefined, opts: { allowRemove?: boolean } = {}): Promise<string | null | undefined> {
    const { DateSheetComponent } = await import('./date-sheet.component');
    const modal = await this.modals.create({
      component: DateSheetComponent,
      componentProps: { value: value ?? null, allowRemove: opts.allowRemove ?? !!value },
      ...bottomSheet(),
    });
    await modal.present();
    const { data, role } = await modal.onDidDismiss<{ value: string | null }>();
    return role === 'select' ? (data?.value ?? null) : undefined;
  }
}

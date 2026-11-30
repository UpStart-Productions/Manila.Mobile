import { Injectable, inject } from '@angular/core';
import { ModalController } from '@ionic/angular/standalone';
import { PickerOptions } from './picker-sheet.component';
import { bottomSheet } from './bottom-sheet';

/** Opens the shared picker sheet. Resolves with the chosen id, null for the "none" choice, or undefined when closed. */
@Injectable({ providedIn: 'root' })
export class PickerService {
  private readonly modals = inject(ModalController);

  async pick(options: PickerOptions): Promise<string | null | undefined> {
    const { PickerSheetComponent } = await import('./picker-sheet.component');
    const tall = (options.search ?? options.options.length > 7) || options.options.length > 6;
    const modal = await this.modals.create({
      component: PickerSheetComponent,
      componentProps: { options },
      ...bottomSheet({ height: tall ? 0.92 : 0.6 }),
    });
    await modal.present();
    const { data, role } = await modal.onDidDismiss<{ id: string | null }>();
    return role === 'select' ? (data?.id ?? null) : undefined;
  }
}

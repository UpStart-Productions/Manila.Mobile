import { Injectable, inject } from '@angular/core';
import { ModalController } from '@ionic/angular/standalone';
import { blurOnClose, bottomSheet } from './bottom-sheet';

/** Opens the reaction picker. Resolves with one emoji or null when cancelled. */
@Injectable({ providedIn: 'root' })
export class EmojiPickService {
  private readonly modals = inject(ModalController);

  async pick(title = 'React'): Promise<string | null> {
    const { EmojiPickSheetComponent } = await import('./emoji-pick.sheet');
    const modal = await this.modals.create({
      component: EmojiPickSheetComponent,
      componentProps: { title },
      // Fixed height — auto-height sheets only show the toolbar when the body is ion-content (picker sheets use the same).
      ...bottomSheet({ height: 0.5 }),
    });
    blurOnClose(modal);
    await modal.present();
    const { data, role } = await modal.onDidDismiss<string>();
    return role === 'select' && data ? data : null;
  }
}
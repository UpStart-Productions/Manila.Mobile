import { Injectable, inject } from '@angular/core';
import { ModalController } from '@ionic/angular/standalone';
import { bottomSheet } from './bottom-sheet';

/** Opens a person's details in the shared half-height bottom sheet. */
@Injectable({ providedIn: 'root' })
export class PeopleSheetService {
  private readonly modals = inject(ModalController);

  async open(id: string): Promise<void> {
    const { PersonDetailSheet } = await import('../../features/people/person-detail.sheet');
    const modal = await this.modals.create({
      component: PersonDetailSheet,
      componentProps: { id },
      ...bottomSheet({ height: 0.55 }),
    });
    await modal.present();
  }
}
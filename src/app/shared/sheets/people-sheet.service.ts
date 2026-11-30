import { Injectable, inject } from '@angular/core';
import { ModalController } from '@ionic/angular/standalone';
import { bottomSheet } from './bottom-sheet';
import type { Contact } from '../../core/models';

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

  /** Add or edit a contact; returns the saved contact, or null when cancelled. */
  async openForm(contactId?: string): Promise<Contact | null> {
    const { PersonFormSheet } = await import('../../features/people/person-form.sheet');
    const modal = await this.modals.create({
      component: PersonFormSheet,
      componentProps: { contactId },
    });
    await modal.present();
    const { data, role } = await modal.onDidDismiss<Contact>();
    return role === 'save' ? data ?? null : null;
  }
}
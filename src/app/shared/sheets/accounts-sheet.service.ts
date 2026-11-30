import { Injectable, inject } from '@angular/core';
import { ModalController } from '@ionic/angular/standalone';
import type { Account } from '../../core/models';

/** Full-screen add-account form (same pattern as people). */
@Injectable({ providedIn: 'root' })
export class AccountsSheetService {
  private readonly modals = inject(ModalController);

  /** Returns the new account, or null when cancelled. */
  async openForm(): Promise<Account | null> {
    const { AccountFormSheet } = await import('../../features/accounts/account-form.sheet');
    const modal = await this.modals.create({
      component: AccountFormSheet,
    });
    await modal.present();
    const { data, role } = await modal.onDidDismiss<Account>();
    return role === 'save' ? data ?? null : null;
  }
}
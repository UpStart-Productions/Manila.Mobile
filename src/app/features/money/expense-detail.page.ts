import { Component, inject } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { IonContent, ModalController, ViewWillEnter } from '@ionic/angular/standalone';
import { AuthService } from '../../core/auth.service';
import { safeInAppReturn } from '../../core/nav';
import { shellFor } from '../../core/shell';
import { openExpenseSheet } from './expense.sheet';

/**
 * Deep links and legacy routes to `/tabs/expenses/:id` open the expense bottom sheet, not a second full-screen layout.
 */
@Component({
  selector: 'app-expense-detail',
  imports: [IonContent],
  template: `<ion-content></ion-content>`,
})
export class ExpenseDetailPage implements ViewWillEnter {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly modals = inject(ModalController);
  private readonly auth = inject(AuthService);

  private presenting = false;

  private readonly id = this.route.snapshot.paramMap.get('id') ?? '';
  private readonly returnTo =
    safeInAppReturn(this.route.snapshot.queryParamMap.get('returnTo')) ??
    (shellFor(this.auth.currentUser()) === 'crew' ? '/tabs/invoices' : '/tabs/money');

  ionViewWillEnter(): void {
    void this.presentSheet();
  }

  private async presentSheet(): Promise<void> {
    if (!this.id || this.presenting) return;
    this.presenting = true;
    await openExpenseSheet(this.modals, this.id, this.returnTo);
    this.presenting = false;
    void this.router.navigateByUrl(this.returnTo, { replaceUrl: true });
  }
}
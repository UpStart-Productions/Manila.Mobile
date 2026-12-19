import { Component, Input, OnInit, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { AlertController, IonButton, IonButtons, IonContent, IonHeader, IonSpinner, IonTitle, IonToolbar, ModalController, ToastController } from '@ionic/angular/standalone';
import { LucideAngularModule } from 'lucide-angular';
import { Expense, money } from '../../core/models';
import { MoneyService } from '../../core/money.service';
import { resolveAssetUrl } from '../../core/asset-url.util';
import { apiErrorMessage } from '../../shared/initials';
import { blurOnClose, bottomSheet } from '../../shared/sheets/bottom-sheet';
import { expenseDateLabel, expenseStatusChipClass, expenseStatusLabel } from './expense.util';

/**
 * One expense in a bottom sheet (expenses don't hold much): amount, what it was, the receipt photo, the day and
 * where it stands. Edit opens the full form while the expense isn't on an invoice yet.
 */
@Component({
  selector: 'app-expense-sheet',
  imports: [LucideAngularModule, IonHeader, IonToolbar, IonTitle, IonButtons, IonButton, IonContent, IonSpinner],
  template: `
    <ion-header class="manila-surface">
      <ion-toolbar>
        <ion-title>Expense</ion-title>
        <ion-buttons slot="end">
          <ion-button (click)="close()" aria-label="Close"><i-lucide name="x" [size]="24"></i-lucide></ion-button>
        </ion-buttons>
      </ion-toolbar>
    </ion-header>
    <ion-content class="manila-surface expense-sheet-content">
      @if (expense(); as e) {
        <div class="manila-hero">
          <h1 class="t-numeric">{{ money(e.amount) }}</h1>
          <p class="t-body">{{ e.description }}</p>
          <div class="manila-chip-row">
            <span class="manila-chip manila-chip--status" [class]="statusChipClass(e)">{{ statusLabel(e) }}</span>
          </div>
        </div>
        @if (e.receiptUrl) {
          <div class="manila-page-pad">
            <img class="manila-photo manila-photo--lg" [src]="asset(e.receiptUrl)" alt="Receipt or product photo" loading="lazy" />
          </div>
        }
        <div class="manila-card manila-card--pad manila-facts">
          <div>Date<span class="manila-facts__value">{{ dateLabel(e.incurredAt) }}</span></div>
          <div>Category<span class="manila-facts__value">{{ e.category || 'None' }}</span></div>
          @if (e.notes) {
            <div>Notes<span class="manila-facts__value">{{ e.notes }}</span></div>
          }
        </div>
        <div class="manila-page-pad manila-form-actions">
          @if (onInvoice()) {
            <p class="manila-note">This expense is on an invoice, so it can't be changed or deleted here.</p>
          } @else {
            <ion-button expand="block" fill="outline" (click)="edit()">Edit expense</ion-button>
            <ion-button expand="block" fill="clear" color="danger" [disabled]="deleting()" (click)="confirmDelete()">Delete expense</ion-button>
          }
        </div>
      } @else if (error()) {
        <div class="manila-state"><p>{{ error() }}</p></div>
      } @else {
        <div class="manila-state"><ion-spinner name="crescent"></ion-spinner></div>
      }
    </ion-content>
  `,
  styles: [
    `
      /* Half-height sheet that can be dragged up: room for the home indicator at the bottom. */
      .expense-sheet-content {
        --padding-bottom: calc(var(--space-4) + var(--ion-safe-area-bottom, 0px));
      }
    `,
  ],
})
export class ExpenseSheet implements OnInit {
  @Input({ required: true }) expenseId!: string;
  /** Where Edit returns to when saved. */
  @Input() returnTo = '/tabs/invoices';

  private readonly modal = inject(ModalController);
  private readonly moneyService = inject(MoneyService);
  private readonly router = inject(Router);
  private readonly alerts = inject(AlertController);
  private readonly toasts = inject(ToastController);

  readonly money = money;
  readonly dateLabel = expenseDateLabel;
  readonly statusLabel = expenseStatusLabel;
  readonly statusChipClass = expenseStatusChipClass;
  readonly expense = signal<Expense | null>(null);
  readonly error = signal<string | null>(null);
  readonly deleting = signal(false);
  readonly onInvoice = computed(() => {
    const e = this.expense();
    return !!(e?.reimbursementInvoice || e?.billingInvoice);
  });

  async ngOnInit(): Promise<void> {
    try {
      this.expense.set(await firstValueFrom(this.moneyService.expense(this.expenseId)));
    } catch (err) {
      this.error.set(apiErrorMessage(err, 'this expense'));
    }
  }

  asset(url: string): string | null {
    return resolveAssetUrl(url, 'md');
  }

  async edit(): Promise<void> {
    await this.modal.dismiss();
    void this.router.navigate(['/tabs/expenses', this.expenseId, 'edit'], { queryParams: { returnTo: this.returnTo } });
  }

  /** Your own expense, not on an invoice yet: delete it after one confirmation, then close (the list reloads). */
  async confirmDelete(): Promise<void> {
    const e = this.expense();
    if (!e || this.onInvoice()) return;
    const alert = await this.alerts.create({
      header: 'Delete this expense?',
      message: `${e.description} for ${money(e.amount)}. This can't be undone.`,
      buttons: [
        { text: 'Cancel', role: 'cancel' },
        { text: 'Delete', role: 'destructive', handler: () => void this.doDelete() },
      ],
    });
    await alert.present();
  }

  private async doDelete(): Promise<void> {
    this.deleting.set(true);
    try {
      await firstValueFrom(this.moneyService.deleteExpense(this.expenseId));
      await this.modal.dismiss(null, 'deleted');
      const t = await this.toasts.create({ message: 'Expense deleted.', duration: 2200, position: 'top' });
      await t.present();
    } catch (err) {
      this.deleting.set(false);
      const t = await this.toasts.create({ message: apiErrorMessage(err, 'this expense'), duration: 2800, position: 'top', color: 'danger' });
      await t.present();
    }
  }

  close(): void {
    void this.modal.dismiss();
  }
}

/** Open one expense in a bottom sheet. Resolves true when it was deleted there. */
export async function openExpenseSheet(modals: ModalController, expenseId: string, returnTo?: string): Promise<boolean> {
  const modal = await modals.create({
    component: ExpenseSheet,
    componentProps: { expenseId, ...(returnTo ? { returnTo } : {}) },
    ...bottomSheet({ height: 0.6, expandToFull: true }),
  });
  blurOnClose(modal);
  await modal.present();
  const { role } = await modal.onDidDismiss();
  return role === 'deleted';
}

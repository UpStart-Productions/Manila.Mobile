import { Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import {
  AlertController,
  IonContent,
  IonIcon,
  IonItem,
  IonItemOption,
  IonItemOptions,
  IonItemSliding,
  IonLabel,
  IonList,
  IonRefresher,
  IonRefresherContent,
  ModalController,
  RefresherCustomEvent,
  ToastController,
  ViewWillEnter,
} from '@ionic/angular/standalone';
import { LucideAngularModule } from 'lucide-angular';
import { DetailHeaderComponent } from '../../shared/detail-header.component';
import { SkeletonListComponent } from '../../shared/skeleton-list.component';
import { AuthService } from '../../core/auth.service';
import { MoneyService } from '../../core/money.service';
import { Expense, money, toNumber } from '../../core/models';
import { dateOnlyKey, formatDay } from '../../core/dates';
import { apiErrorMessage } from '../../shared/initials';
import { fadeOutSlidingRow, slidingFromEvent } from '../../shared/swipe-remove';
import { expenseCanDelete, expenseStatusChipClass, expenseStatusLabel } from './expense.util';
import { openExpenseSheet } from './expense.sheet';

/** Every expense you've logged, newest first by month, with where each stands. Tap one to see it. */
@Component({
  selector: 'app-my-expenses',
  imports: [
    LucideAngularModule,
    DetailHeaderComponent,
    SkeletonListComponent,
    IonContent,
    IonRefresher,
    IonRefresherContent,
    IonList,
    IonItemSliding,
    IonItem,
    IonLabel,
    IonItemOptions,
    IonItemOption,
    IonIcon,
  ],
  template: `
    <app-detail-header backHref="/tabs/invoices" title="Your expenses"></app-detail-header>
    <ion-content class="manila-list-content">
      <ion-refresher slot="fixed" (ionRefresh)="refresh($event)"><ion-refresher-content></ion-refresher-content></ion-refresher>
      @if (loading()) {
        <app-skeleton-list [rows]="5"></app-skeleton-list>
      } @else if (error()) {
        <div class="manila-state"><p>{{ error() }}</p></div>
      } @else if (!expenses().length) {
        <div class="manila-state">
          <div class="manila-state-icon"><i-lucide name="receipt" [size]="26"></i-lucide></div>
          <h2>No expenses yet</h2>
          <p>Tap + to log one. Attach a receipt photo if you want.</p>
        </div>
      } @else {
        @for (m of months(); track m.key) {
          <div class="manila-section-head">{{ m.label }} <span class="t-secondary t-muted t-numeric">{{ money(m.total) }}</span></div>
          <div class="manila-card">
            <ion-list lines="none">
              @for (e of m.items; track e.id) {
                @if (expenseCanDelete(e)) {
                  <ion-item-sliding>
                    <ion-item lines="full" [button]="true" [detail]="false" (click)="open(e)">
                      <span slot="start" class="manila-tile" [class.manila-tile--muted]="!e.receiptUrl">
                        <i-lucide [name]="e.receiptUrl ? 'receipt' : 'wallet'" [size]="18"></i-lucide>
                      </span>
                      <ion-label class="ion-text-wrap">
                        <div class="manila-row__title">{{ e.description }}</div>
                        <div class="manila-row__sub manila-invoice-row-meta">
                          <span class="manila-chip manila-chip--status" [class]="statusChipClass(e)">{{ statusLabel(e) }}</span>
                          <span>{{ day(e.incurredAt) }}</span>
                        </div>
                      </ion-label>
                      <span slot="end" class="manila-row__value t-numeric">{{ money(e.amount) }}</span>
                    </ion-item>
                    <ion-item-options slot="end">
                      <ion-item-option color="danger" aria-label="Delete" (click)="swipeDelete(e, $event)">
                        <ion-icon slot="icon-only" name="trash"></ion-icon>
                      </ion-item-option>
                    </ion-item-options>
                  </ion-item-sliding>
                } @else {
                  <ion-item lines="full" [button]="true" [detail]="false" (click)="open(e)">
                    <span slot="start" class="manila-tile" [class.manila-tile--muted]="!e.receiptUrl">
                      <i-lucide [name]="e.receiptUrl ? 'receipt' : 'wallet'" [size]="18"></i-lucide>
                    </span>
                    <ion-label class="ion-text-wrap">
                      <div class="manila-row__title">{{ e.description }}</div>
                      <div class="manila-row__sub manila-invoice-row-meta">
                        <span class="manila-chip manila-chip--status" [class]="statusChipClass(e)">{{ statusLabel(e) }}</span>
                        <span>{{ day(e.incurredAt) }}</span>
                      </div>
                    </ion-label>
                    <span slot="end" class="manila-row__value t-numeric">{{ money(e.amount) }}</span>
                  </ion-item>
                }
              }
            </ion-list>
          </div>
        }
      }
    </ion-content>
    <button type="button" class="manila-fab" aria-label="Log an expense" (click)="logNew()">
      <i-lucide name="plus" [size]="26"></i-lucide>
    </button>
  `,
})
export class MyExpensesPage implements ViewWillEnter {
  private readonly moneyService = inject(MoneyService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly modals = inject(ModalController);
  private readonly alerts = inject(AlertController);
  private readonly toasts = inject(ToastController);

  readonly money = money;
  readonly expenseCanDelete = expenseCanDelete;
  readonly statusLabel = expenseStatusLabel;
  readonly statusChipClass = expenseStatusChipClass;
  readonly expenses = signal<Expense[]>([]);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);

  /** Grouped by month (by each expense's own day), newest first, with the month's total. */
  readonly months = computed(() => {
    const byMonth = new Map<string, Expense[]>();
    const sorted = [...this.expenses()].sort((a, b) => (dateOnlyKey(b.incurredAt) ?? '').localeCompare(dateOnlyKey(a.incurredAt) ?? ''));
    for (const e of sorted) {
      const key = (dateOnlyKey(e.incurredAt) ?? '').slice(0, 7);
      byMonth.set(key, [...(byMonth.get(key) ?? []), e]);
    }
    return [...byMonth.entries()].map(([key, items]) => ({
      key,
      label: key ? formatDay(`${key}-01`, { month: 'long', year: 'numeric' }) : 'No date',
      total: items.reduce((s, e) => s + toNumber(e.amount), 0),
      items,
    }));
  });

  ionViewWillEnter(): void {
    void this.load();
  }

  async refresh(event: RefresherCustomEvent): Promise<void> {
    await this.load();
    await event.target.complete();
  }

  day(incurredAt: string): string {
    return formatDay(incurredAt, { month: 'short', day: 'numeric' });
  }

  async open(e: Expense): Promise<void> {
    const deleted = await openExpenseSheet(this.modals, e.id, '/tabs/expenses');
    if (deleted) {
      this.expenses.set(this.expenses().filter((x) => x.id !== e.id));
    } else {
      void this.load();
    }
  }

  async swipeDelete(e: Expense, event: Event): Promise<void> {
    event.stopPropagation();
    const sliding = slidingFromEvent(event);
    const alert = await this.alerts.create({
      header: 'Delete this expense?',
      message: `${e.description} for ${money(e.amount)}. This can't be undone.`,
      buttons: [
        { text: 'Cancel', role: 'cancel' },
        { text: 'Delete', role: 'destructive' },
      ],
    });
    await alert.present();
    const { role } = await alert.onDidDismiss();
    if (role !== 'destructive') {
      await sliding?.close().catch(() => undefined);
      return;
    }
    await fadeOutSlidingRow(sliding);
    const snapshot = this.expenses();
    this.expenses.update((list) => list.filter((x) => x.id !== e.id));
    try {
      await firstValueFrom(this.moneyService.deleteExpense(e.id));
      const t = await this.toasts.create({ message: 'Expense deleted.', duration: 2200, position: 'top' });
      await t.present();
    } catch (err) {
      this.expenses.set(snapshot);
      const t = await this.toasts.create({
        message: apiErrorMessage(err, 'this expense'),
        duration: 2800,
        position: 'top',
        color: 'danger',
      });
      await t.present();
    }
  }

  logNew(): void {
    void this.router.navigate(['/tabs/expenses/new'], { queryParams: { returnTo: '/tabs/expenses' } });
  }

  private async load(): Promise<void> {
    try {
      this.expenses.set(await firstValueFrom(this.moneyService.expenses({ userId: this.auth.currentUser()?.id })));
      this.error.set(null);
    } catch (err) {
      this.error.set(apiErrorMessage(err, 'your expenses'));
    } finally {
      this.loading.set(false);
    }
  }
}
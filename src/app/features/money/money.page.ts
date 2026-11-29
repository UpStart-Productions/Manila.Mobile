import { Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import {
  IonContent,
  IonRefresher,
  IonRefresherContent,
  IonSegment,
  IonSegmentButton,
  IonLabel,
  RefresherCustomEvent,
  ViewWillEnter,
} from '@ionic/angular/standalone';
import { Browser } from '@capacitor/browser';
import { LucideAngularModule } from 'lucide-angular';
import { MainHeaderComponent } from '../../shared/main-header.component';
import { MenuItem } from '../../core/overlays.service';
import { MoneyService } from '../../core/money.service';
import { AuthService } from '../../core/auth.service';
import { Expense, Invoice, money, toNumber } from '../../core/models';
import { WEB_APP_URL } from '../../core/record-links';
import { apiErrorMessage } from '../../shared/initials';

type View = 'invoices' | 'expenses';

/** Money: invoices (what's owed to you) and expenses (what you spent), one switch apart. */
@Component({
  selector: 'app-money',
  templateUrl: 'money.page.html',
  styleUrls: ['money.page.scss'],
  imports: [RouterLink, LucideAngularModule, MainHeaderComponent, IonContent, IonRefresher, IonRefresherContent, IonSegment, IonSegmentButton, IonLabel],
})
export class MoneyPage implements ViewWillEnter {
  private readonly moneyService = inject(MoneyService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  readonly money = money;
  readonly view = signal<View>('invoices');
  readonly invoices = signal<Invoice[]>([]);
  readonly expenses = signal<Expense[]>([]);
  readonly invoicesError = signal<string | null>(null);
  readonly expensesError = signal<string | null>(null);
  readonly loaded = signal(false);

  readonly menu: MenuItem[] = [
    { label: 'Snap a receipt', handler: () => this.snap() },
    { label: 'Add an expense', handler: () => void this.router.navigate(['/expenses/new']) },
    { label: 'Invoices on the web', handler: () => Browser.open({ url: `${WEB_APP_URL}/invoices` }) },
  ];

  readonly outstanding = computed(() => this.invoices().filter((i) => i.status === 'SENT'));
  readonly owed = computed(() => this.outstanding().reduce((s, i) => s + toNumber(i.total) - toNumber(i.amountPaid), 0));
  readonly overdue = computed(() => this.outstanding().filter((i) => isOverdue(i)));
  readonly drafts = computed(() => this.invoices().filter((i) => i.status === 'DRAFT'));
  readonly paid = computed(() =>
    this.invoices()
      .filter((i) => i.status === 'PAID')
      .sort((a, b) => (b.paidAt ?? '').localeCompare(a.paidAt ?? ''))
      .slice(0, 10),
  );

  readonly monthSpent = computed(() => this.expenses().reduce((s, e) => s + toNumber(e.amount), 0));
  readonly expenseDays = computed(() => {
    const byDay = new Map<string, Expense[]>();
    for (const e of [...this.expenses()].sort((a, b) => b.incurredAt.localeCompare(a.incurredAt))) {
      const key = e.incurredAt.slice(0, 10);
      byDay.set(key, [...(byDay.get(key) ?? []), e]);
    }
    return [...byDay.entries()].map(([key, items]) => ({
      label: new Date(`${key}T12:00:00`).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' }),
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

  snap(): void {
    void this.router.navigate(['/expenses/new'], { queryParams: { camera: 1 } });
  }

  invoiceLine(i: Invoice): string {
    if (i.status === 'PAID') return `Paid ${shortDate(i.paidAt)}`;
    if (i.status === 'DRAFT') return 'Draft';
    if (!i.dueDate) return 'Sent';
    return isOverdue(i) ? `Overdue since ${shortDate(i.dueDate)}` : `Due ${shortDate(i.dueDate)}`;
  }

  isOverdue = isOverdue;
  isText = (v: unknown): v is string => typeof v === 'string' && !!v;

  private async load(): Promise<void> {
    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();
    await Promise.all([
      firstValueFrom(this.moneyService.invoices())
        .then((list) => {
          this.invoices.set(list.filter((i) => i.status !== 'VOID'));
          this.invoicesError.set(null);
        })
        .catch((err) => this.invoicesError.set(apiErrorMessage(err, 'invoices'))),
      firstValueFrom(this.moneyService.expenses({ userId: this.auth.currentUser()?.id, from: monthStart }))
        .then((list) => {
          this.expenses.set(list);
          this.expensesError.set(null);
        })
        .catch((err) => this.expensesError.set(apiErrorMessage(err, 'expenses'))),
    ]);
    this.loaded.set(true);
  }
}

function isOverdue(i: Invoice): boolean {
  return i.status === 'SENT' && !!i.dueDate && new Date(i.dueDate).getTime() < Date.now() - 86400000;
}

function shortDate(iso: string | null): string {
  return iso ? new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : '';
}

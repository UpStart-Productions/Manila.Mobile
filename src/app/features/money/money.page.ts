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
import { LucideAngularModule } from 'lucide-angular';
import { MainHeaderComponent } from '../../shared/main-header.component';
import { MoneyService } from '../../core/money.service';
import { AuthService } from '../../core/auth.service';
import { Expense, Invoice, money, toNumber } from '../../core/models';
import { businessMonthStart, dateOnlyKey, formatDay } from '../../core/dates';
import { apiErrorMessage } from '../../shared/initials';
import {
  InvoiceFlow,
  InvoiceParty,
  invoiceFlow,
  invoiceFlowClass,
  invoiceIsOverdue,
  invoiceParty,
  invoiceSignedAmount,
  invoiceStatusChipClass,
  invoiceStatusLine,
  invoiceStatusListLabel,
} from './invoice.util';
import { InvoicePartyAvatarComponent } from './invoice-party-avatar.component';

/** An invoice as one bank-statement line: who's on the other side and which way the money goes. */
type InvoiceRow = { invoice: Invoice; flow: InvoiceFlow; party: InvoiceParty; amount: string; flowClass: string; statusLine: string };

type View = 'invoices' | 'expenses';

/** Money: invoices (what's owed to you) and expenses (what you spent), one switch apart. */
@Component({
  selector: 'app-money',
  templateUrl: 'money.page.html',
  imports: [RouterLink, LucideAngularModule, MainHeaderComponent, InvoicePartyAvatarComponent, IonContent, IonRefresher, IonRefresherContent, IonSegment, IonSegmentButton, IonLabel],
})
export class MoneyPage implements ViewWillEnter {
  private readonly moneyService = inject(MoneyService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  readonly money = money;
  readonly invoiceStatusChipClass = invoiceStatusChipClass;
  readonly invoiceStatusListLabel = invoiceStatusListLabel;
  readonly view = signal<View>('invoices');
  readonly invoices = signal<Invoice[]>([]);
  readonly expenses = signal<Expense[]>([]);
  readonly invoicesError = signal<string | null>(null);
  readonly expensesError = signal<string | null>(null);
  readonly loaded = signal(false);

  /** Every invoice as a statement line, worked out once per load. */
  readonly rows = computed<InvoiceRow[]>(() => {
    const user = this.auth.currentUser();
    return this.invoices().map((invoice) => {
      const flow = invoiceFlow(invoice, user);
      return {
        invoice,
        flow,
        party: invoiceParty(invoice, user),
        amount: invoiceSignedAmount(invoice.total, flow),
        flowClass: invoiceFlowClass(flow),
        statusLine: invoiceStatusLine(invoice, flow),
      };
    });
  });

  readonly outstanding = computed(() => this.rows().filter((r) => r.invoice.status === 'SENT'));
  /** Owed to you: only money coming in. Bills you owe your crew show in the list as money out, not here. */
  private readonly owedToYou = computed(() => this.outstanding().filter((r) => r.flow === 'in'));
  readonly owed = computed(() => this.owedToYou().reduce((s, r) => s + toNumber(r.invoice.total) - toNumber(r.invoice.amountPaid), 0));
  readonly overdue = computed(() => this.owedToYou().filter((r) => invoiceIsOverdue(r.invoice)));
  readonly drafts = computed(() => this.rows().filter((r) => r.invoice.status === 'DRAFT'));
  readonly paid = computed(() =>
    this.rows()
      .filter((r) => r.invoice.status === 'PAID')
      .sort((a, b) => (b.invoice.paidAt ?? '').localeCompare(a.invoice.paidAt ?? ''))
      .slice(0, 10),
  );

  readonly monthSpent = computed(() => this.expenses().reduce((s, e) => s + toNumber(e.amount), 0));
  readonly expenseDays = computed(() => {
    const byDay = new Map<string, Expense[]>();
    for (const e of [...this.expenses()].sort((a, b) => b.incurredAt.localeCompare(a.incurredAt))) {
      const key = dateOnlyKey(e.incurredAt) ?? '';
      byDay.set(key, [...(byDay.get(key) ?? []), e]);
    }
    return [...byDay.entries()].map(([key, items]) => ({
      label: formatDay(key, { weekday: 'short', month: 'short', day: 'numeric' }),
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

  newInvoice(): void {
    void this.router.navigateByUrl('/tabs/invoices/new');
  }

  newExpense(): void {
    void this.router.navigate(['/tabs/expenses/new']);
  }


  isOverdue = invoiceIsOverdue;
  isText = (v: unknown): v is string => typeof v === 'string' && !!v;

  private async load(): Promise<void> {
    const monthStart = businessMonthStart().toISOString();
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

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
import { InvoiceDetailResponse, MoneyService } from '../../core/money.service';
import { AuthService } from '../../core/auth.service';
import { Expense, Invoice, money, toNumber } from '../../core/models';
import { businessMomentDayKey, businessMonthStart, businessTodayKey, dateOnlyKey, formatDay } from '../../core/dates';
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

/** One line under Expenses: something you bought, or a crew bill you paid. */
type SpendLine =
  | { kind: 'expense'; key: string; expense: Expense }
  | { kind: 'bill'; key: string; row: InvoiceRow; amount: number };

/** What was paid on an invoice (the total when the paid amount wasn't recorded). */
type BillLine = NonNullable<InvoiceDetailResponse['lineItems']>[number];

/**
 * What a bill line was spent on: an expense line ("11/06/26 — Supplies" + what was bought) counts under its
 * category; a service line ("12/18/26 — Cleaning Chez Nous Chalet") under the service, without the property name.
 */
function billLineCategory(l: BillLine): string {
  const [head = ''] = l.description.split('\n');
  const dash = head.indexOf(' — ');
  const after = (dash >= 0 ? head.slice(dash + 3) : head).trim();
  const isExpense = !!l.expenseIds?.length || l.description.includes('\n');
  if (isExpense) return after || 'Other';
  const property = l.project?.name?.trim();
  const service = property && after.endsWith(property) ? after.slice(0, -property.length).trim() : after;
  return service || 'Services';
}

function paidAmount(i: Invoice): number {
  return i.amountPaid != null && toNumber(i.amountPaid) > 0 ? toNumber(i.amountPaid) : toNumber(i.total);
}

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
  /** Owed to you: only money coming in. */
  private readonly owedToYou = computed(() => this.outstanding().filter((r) => r.flow === 'in'));
  readonly owed = computed(() => this.owedToYou().reduce((s, r) => s + toNumber(r.invoice.total) - toNumber(r.invoice.amountPaid), 0));
  readonly overdue = computed(() => this.owedToYou().filter((r) => invoiceIsOverdue(r.invoice)));
  /** You owe: sent bills from crew and others that you haven't paid yet (what's left on each). */
  private readonly owedByYou = computed(() => this.outstanding().filter((r) => r.flow === 'out'));
  readonly youOwe = computed(() => this.owedByYou().reduce((s, r) => s + toNumber(r.invoice.total) - toNumber(r.invoice.amountPaid), 0));
  readonly youOweOverdue = computed(() => this.owedByYou().filter((r) => invoiceIsOverdue(r.invoice)));
  readonly drafts = computed(() => this.rows().filter((r) => r.invoice.status === 'DRAFT'));
  readonly paid = computed(() =>
    this.rows()
      .filter((r) => r.invoice.status === 'PAID')
      .sort((a, b) => (b.invoice.paidAt ?? '').localeCompare(a.invoice.paidAt ?? ''))
      .slice(0, 10),
  );

  /** Crew bills you paid this month: paying an invoice is spending, so it sits with your expenses. */
  readonly billsPaidThisMonth = computed(() => {
    const monthKey = businessTodayKey().slice(0, 7);
    return this.rows().filter(
      (r) => r.flow === 'out' && r.invoice.status === 'PAID' && !!r.invoice.paidAt && businessMomentDayKey(r.invoice.paidAt).slice(0, 7) === monthKey,
    );
  });

  readonly monthSpent = computed(
    () =>
      this.expenses().reduce((s, e) => s + toNumber(e.amount), 0) +
      this.billsPaidThisMonth().reduce((s, r) => s + paidAmount(r.invoice), 0),
  );

  /** Your expenses and the bills you paid, by day, newest first. */
  readonly expenseDays = computed(() => {
    const lines: SpendLine[] = [
      ...this.expenses().map((e): SpendLine => ({ kind: 'expense', key: dateOnlyKey(e.incurredAt) ?? '', expense: e })),
      ...this.billsPaidThisMonth().map(
        (r): SpendLine => ({ kind: 'bill', key: businessMomentDayKey(r.invoice.paidAt!), row: r, amount: paidAmount(r.invoice) }),
      ),
    ].sort((a, b) => b.key.localeCompare(a.key));
    const byDay = new Map<string, SpendLine[]>();
    for (const line of lines) byDay.set(line.key, [...(byDay.get(line.key) ?? []), line]);
    return [...byDay.entries()].map(([key, items]) => ({
      label: formatDay(key, { weekday: 'short', month: 'short', day: 'numeric' }),
      items,
    }));
  });

  /** Full lines of the bills paid this month (the list only carries each invoice's first line), by invoice id. */
  private readonly billLines = signal(new Map<string, BillLine[]>());

  /**
   * Biggest category this month: your expenses by expense category, plus bills you paid by the service on them
   * (Cleaning, Hot Tub Maintenance) or, for expenses on a bill, their category. The single biggest group.
   */
  readonly topCategory = computed<{ name: string; amount: number } | null>(() => {
    const totals = new Map<string, number>();
    const add = (name: string, amount: number) => totals.set(name, (totals.get(name) ?? 0) + amount);
    for (const e of this.expenses()) add(e.category?.trim() || 'Other', toNumber(e.amount));
    for (const r of this.billsPaidThisMonth()) {
      const lines = this.billLines().get(r.invoice.id);
      if (!lines?.length) {
        add('Crew bills', paidAmount(r.invoice));
        continue;
      }
      for (const l of lines) add(billLineCategory(l), toNumber(l.amount));
    }
    let top: { name: string; amount: number } | null = null;
    for (const [name, amount] of totals) if (amount > 0 && (!top || amount > top.amount)) top = { name, amount };
    return top;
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

  /** Fetch the lines of each bill paid this month (a handful), for Biggest category. */
  private async loadBillLines(): Promise<void> {
    const bills = this.billsPaidThisMonth();
    const entries = await Promise.all(
      bills.map((r) =>
        firstValueFrom(this.moneyService.invoice(r.invoice.id))
          .then((d) => [r.invoice.id, d.lineItems ?? []] as const)
          .catch(() => [r.invoice.id, [] as BillLine[]] as const),
      ),
    );
    this.billLines.set(new Map(entries.map(([id, lines]) => [id, [...lines]])));
  }

  private async load(): Promise<void> {
    const monthStart = businessMonthStart().toISOString();
    await Promise.all([
      firstValueFrom(this.moneyService.invoices())
        .then((list) => {
          this.invoices.set(list.filter((i) => i.status !== 'VOID'));
          this.invoicesError.set(null);
          void this.loadBillLines();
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

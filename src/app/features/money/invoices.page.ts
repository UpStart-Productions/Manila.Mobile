import { Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import {
  AlertController,
  IonButton,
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
  ViewDidEnter,
} from '@ionic/angular/standalone';
import { LucideAngularModule } from 'lucide-angular';
import { MainHeaderComponent } from '../../shared/main-header.component';
import { SkeletonListComponent } from '../../shared/skeleton-list.component';
import { AuthService } from '../../core/auth.service';
import { MoneyService } from '../../core/money.service';
import { Invoice, InvoicePreview, InvoicePreviewLine, canUseArea, money } from '../../core/models';
import { formatBusinessMomentDay } from '../../core/dates';
import { apiErrorMessage } from '../../shared/initials';
import { TimeEntriesService } from '../../core/time-entries.service';
import { TimeEntrySheet } from '../time/time-entry.sheet';
import { ALL_UNBILLED_FROM, invoiceWorkLineTitle, localToday } from './invoice.util';
import { myBillsToBusiness } from './my-invoices.page';
import { openExpenseSheet } from './expense.sheet';
import { fadeOutSlidingRow, slidingFromEvent } from '../../shared/swipe-remove';
import { TimerService } from '../../core/timer.service';

/** One thing not invoiced yet, for the expanded Ready to invoice list. */
/** detail: the date, plus an expense's category ("Supplies · Nov 6"). */
type ReadyItem = {
  key: string;
  title: string;
  detail: string;
  amount: number;
  expense: boolean;
  expenseId?: string;
  timeEntryId?: string;
};

/**
 * Your money (the crew's Money tab). Ready to invoice: the total and what it's made of, tap to see each item, and
 * Create invoice right there. Then Your expenses and Your invoices, each its own list.
 */
@Component({
  selector: 'app-invoices',
  imports: [
    RouterLink,
    LucideAngularModule,
    MainHeaderComponent,
    SkeletonListComponent,
    IonContent,
    IonRefresher,
    IonRefresherContent,
    IonButton,
    IonList,
    IonItemSliding,
    IonItem,
    IonLabel,
    IonItemOptions,
    IonItemOption,
    IonIcon,
  ],
  template: `
    <app-main-header title="Money"></app-main-header>
    <ion-content class="manila-list-content">
      <ion-refresher slot="fixed" (ionRefresh)="refresh($event)"><ion-refresher-content></ion-refresher-content></ion-refresher>

      @if (loading()) {
        <app-skeleton-list [rows]="4"></app-skeleton-list>
      } @else {
        <div class="manila-section-head">Ready to invoice</div>
        <div class="manila-card manila-card--pad ready">
          @if (previewError()) {
            <p class="t-secondary t-muted">{{ previewError() }}</p>
          } @else {
            <span class="t-figure t-numeric">{{ money(preview()?.subtotal ?? 0) }}</span>
            @if (readyItems().length) {
              <button type="button" class="ready__toggle t-secondary" [attr.aria-expanded]="expanded()" (click)="expanded.set(!expanded())">
                <span>{{ readyLine() }}</span>
                <i-lucide [name]="expanded() ? 'chevron-up' : 'chevron-down'" [size]="16"></i-lucide>
              </button>
              @if (expanded()) {
                <div class="ready__list">
                  <ion-list lines="none">
                    @for (x of readyItems(); track x.key) {
                      @if (x.expenseId || x.timeEntryId) {
                        <ion-item-sliding>
                          <ion-item class="ready__item-ion" lines="full" [button]="true" [detail]="false" (click)="openReadyItem(x)">
                            <ion-label class="ion-text-wrap">
                              <div class="t-body">{{ x.title }}</div>
                              <div class="manila-row__sub manila-invoice-row-meta">
                                <span class="manila-chip manila-chip--status" [class]="x.expense ? 'manila-chip--warn' : 'manila-chip--muted'">{{ x.expense ? 'Expense' : 'Service' }}</span>
                                <span>{{ x.detail }}</span>
                              </div>
                            </ion-label>
                            <span slot="end" class="ready__trail">
                              <span class="t-body t-numeric">{{ money(x.amount) }}</span>
                              <i-lucide name="chevron-right" [size]="18" class="t-muted"></i-lucide>
                            </span>
                          </ion-item>
                          <ion-item-options slot="end">
                            <ion-item-option color="danger" aria-label="Delete" (click)="swipeDeleteReadyItem(x, $event)">
                              <ion-icon slot="icon-only" name="trash"></ion-icon>
                            </ion-item-option>
                          </ion-item-options>
                        </ion-item-sliding>
                      } @else {
                        <ion-item class="ready__item-ion" lines="full" [detail]="false">
                          <ion-label class="ion-text-wrap">
                            <div class="t-body">{{ x.title }}</div>
                            <div class="manila-row__sub manila-invoice-row-meta">
                              <span class="manila-chip manila-chip--status" [class]="x.expense ? 'manila-chip--warn' : 'manila-chip--muted'">{{ x.expense ? 'Expense' : 'Service' }}</span>
                              <span>{{ x.detail }}</span>
                            </div>
                          </ion-label>
                          <span slot="end" class="t-body t-numeric">{{ money(x.amount) }}</span>
                        </ion-item>
                      }
                    }
                  </ion-list>
                </div>
              }
            } @else {
              <span class="t-secondary t-muted">Nothing to invoice right now</span>
            }
            @if (preview()?.missingRates?.length) {
              <p class="t-secondary t-danger">Some of your time has no rate yet. Ask the business to set your rate.</p>
            }
            <ion-button expand="block" [disabled]="!preview()?.canGenerate" (click)="create()">Create invoice</ion-button>
          }
        </div>

        <div class="manila-card">
          @if (canLogExpenses()) {
            <a class="manila-row" routerLink="/tabs/expenses">
              <span class="manila-tile"><i-lucide name="receipt" [size]="18"></i-lucide></span>
              <span class="manila-row__text">
                <span class="manila-row__title">Your expenses</span>
                <span class="manila-row__sub">{{ expensesLine() }}</span>
              </span>
              <i-lucide name="chevron-right" [size]="18" class="t-muted"></i-lucide>
            </a>
          }
          <a class="manila-row" routerLink="/tabs/invoices/mine">
            <span class="manila-tile"><i-lucide name="file-text" [size]="18"></i-lucide></span>
            <span class="manila-row__text">
              <span class="manila-row__title">Your invoices</span>
              <span class="manila-row__sub">{{ invoicesLine() }}</span>
            </span>
            <i-lucide name="chevron-right" [size]="18" class="t-muted"></i-lucide>
          </a>
        </div>
      }
    </ion-content>
  `,
  styles: [
    `
      /* Ready-to-invoice card: amount, the tappable breakdown, the list when open, then the button. Only this screen. */
      .ready {
        display: flex;
        flex-direction: column;
        gap: var(--space-2);
      }
      .ready ion-button {
        margin-top: var(--space-2);
      }
      .ready__toggle {
        display: inline-flex;
        align-items: center;
        gap: var(--space-1);
        align-self: flex-start;
        padding: 0;
        border: 0;
        background: transparent;
        color: var(--manila-ocean-dark);
        text-align: left;
      }
      .ready__list {
        margin: 0 calc(-1 * var(--space-4));
        width: calc(100% + 2 * var(--space-4));
        border-top: 1px solid var(--manila-border);
      }
      .ready__list ion-list {
        padding: 0;
        background: transparent;
      }
      .ready__item-ion {
        --background: var(--manila-card);
        --padding-start: var(--space-4);
        --padding-end: var(--space-4);
        --inner-padding-end: 0;
        --min-height: auto;
      }
      .ready__trail {
        display: inline-flex;
        align-items: center;
        gap: var(--space-2);
      }
    `,
  ],
})
export class InvoicesPage implements ViewDidEnter {
  private readonly moneyService = inject(MoneyService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly timeEntries = inject(TimeEntriesService);
  private readonly modals = inject(ModalController);
  private readonly timer = inject(TimerService);
  private readonly alerts = inject(AlertController);
  private readonly toasts = inject(ToastController);

  readonly money = money;
  readonly preview = signal<InvoicePreview | null>(null);
  readonly invoices = signal<Invoice[]>([]);
  readonly loading = signal(true);
  readonly previewError = signal<string | null>(null);
  readonly expanded = signal(false);

  readonly canLogExpenses = computed(() => canUseArea(this.auth.currentUser(), 'expenses'));

  /** Each piece of work and each expense not invoiced yet, oldest first. */
  readonly readyItems = computed<ReadyItem[]>(() => {
    const p = this.preview();
    if (!p) return [];
    const work = workLines(p).map((l: InvoicePreviewLine, i: number) => item(l, `w${i}`, false));
    const expenses = p.expenses.map((l, i) => item(l, `e${i}`, true));
    return [...work, ...expenses];
  });

  /** "3 expenses and 1 cleaning, not invoiced yet": work counted by what it was (cleaning, visit…). */
  readonly readyLine = computed(() => {
    const p = this.preview();
    if (!p) return '';
    const byKind = new Map<string, number>();
    for (const l of workLines(p)) {
      const kind = invoiceWorkLineTitle(l.description).toLowerCase();
      byKind.set(kind, (byKind.get(kind) ?? 0) + 1);
    }
    const parts = [
      ...(p.expenses.length ? [count(p.expenses.length, 'expense')] : []),
      ...[...byKind.entries()].map(([kind, n]) => count(n, kind)),
    ];
    return parts.length ? `${joinParts(parts)}, not invoiced yet` : '';
  });

  readonly expensesLine = computed(() => {
    const n = this.preview()?.expenses.length ?? 0;
    return n ? `${count(n, 'expense')} not invoiced yet` : 'Log what you buy for the job';
  });

  readonly invoicesLine = computed(() => {
    const list = this.invoices();
    if (!list.length) return 'None yet';
    const waiting = list.filter((i) => i.status === 'SENT').length;
    return waiting ? `${count(list.length, 'invoice')} · ${waiting} waiting to be paid` : count(list.length, 'invoice');
  });

  ionViewDidEnter(): void {
    void this.load(!this.preview() && !this.invoices().length);
  }

  async refresh(event: RefresherCustomEvent): Promise<void> {
    await this.load(false);
    await event.target.complete();
  }

  create(): void {
    void this.router.navigate(['/tabs/invoices/new'], { queryParams: { billTo: 'TENANT' } });
  }

  async openExpense(id: string): Promise<void> {
    await openExpenseSheet(this.modals, id, '/tabs/invoices');
    await this.load(false);
  }

  openReadyItem(x: ReadyItem): void {
    if (x.expenseId) void this.openExpense(x.expenseId);
    else if (x.timeEntryId) void this.openTimeEntry(x.timeEntryId);
  }

  async swipeDeleteReadyItem(x: ReadyItem, event: Event): Promise<void> {
    event.stopPropagation();
    if (x.expenseId) await this.swipeDeleteReadyExpense(x.expenseId, x.title, x.amount, event);
    else if (x.timeEntryId) await this.swipeDeleteReadyTimeEntry(x.timeEntryId, event);
  }

  private async swipeDeleteReadyExpense(id: string, title: string, amount: number, event: Event): Promise<void> {
    const sliding = slidingFromEvent(event);
    const alert = await this.alerts.create({
      header: 'Delete this expense?',
      message: `${title} for ${money(amount)}. This can't be undone.`,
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
    try {
      await firstValueFrom(this.moneyService.deleteExpense(id));
      const t = await this.toasts.create({ message: 'Expense deleted.', duration: 2200, position: 'top' });
      await t.present();
      await this.load(false);
    } catch (err) {
      const t = await this.toasts.create({
        message: apiErrorMessage(err, 'this expense'),
        duration: 2800,
        position: 'top',
        color: 'danger',
      });
      await t.present();
      await this.load(false);
    }
  }

  private async swipeDeleteReadyTimeEntry(id: string, event: Event): Promise<void> {
    const sliding = slidingFromEvent(event);
    const alert = await this.alerts.create({
      header: 'Delete this entry?',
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
    try {
      const entry = await firstValueFrom(this.timeEntries.get(id));
      await firstValueFrom(this.timeEntries.remove(id));
      if (!entry.stoppedAt) await this.timer.refresh();
      const t = await this.toasts.create({ message: 'Time entry deleted.', duration: 2200, position: 'top' });
      await t.present();
      await this.load(false);
    } catch (err) {
      const t = await this.toasts.create({
        message: apiErrorMessage(err, 'this entry'),
        duration: 2800,
        position: 'top',
        color: 'danger',
      });
      await t.present();
      await this.load(false);
    }
  }

  async openTimeEntry(id: string): Promise<void> {
    try {
      const entry = await firstValueFrom(this.timeEntries.get(id));
      const modal = await this.modals.create({
        component: TimeEntrySheet,
        componentProps: { day: new Date(entry.startedAt), entry },
        presentingElement: document.querySelector('ion-router-outlet') ?? undefined,
      });
      await modal.present();
      const { role } = await modal.onDidDismiss();
      if (role === 'saved') await this.load(false);
    } catch {
      // Entry gone or no access — refresh the preview.
      await this.load(false);
    }
  }

  private async load(showSkeleton: boolean): Promise<void> {
    if (showSkeleton) this.loading.set(true);
    await Promise.all([
      firstValueFrom(this.moneyService.invoicePreview('TENANT', ALL_UNBILLED_FROM, localToday()))
        .then((p) => {
          this.preview.set(p);
          this.previewError.set(null);
        })
        .catch((err) => this.previewError.set(apiErrorMessage(err, 'your unbilled work'))),
      firstValueFrom(this.moneyService.invoices())
        .then((list) => this.invoices.set(myBillsToBusiness(list, this.auth.currentUser()?.id)))
        .catch(() => this.invoices.set([])),
    ]);
    this.loading.set(false);
  }
}

/** Every line of work across projects. */
function workLines(p: InvoicePreview): InvoicePreviewLine[] {
  return p.projects.reduce<InvoicePreviewLine[]>((all, g) => all.concat(g.lines), []);
}

/**
 * An expense line reads "11/06/26 — Supplies" then, on the next line, what was bought ("Bedroom door lock"):
 * the purchase is the title and the category goes beside the date. Work keeps its visit type ("Cleaning").
 */
function item(l: InvoicePreviewLine, key: string, expense: boolean): ReadyItem {
  const day = l.startedAt ? formatBusinessMomentDay(l.startedAt, { month: 'short', day: 'numeric' }) : '';
  if (!expense) {
    return {
      key,
      title: invoiceWorkLineTitle(l.description),
      detail: day,
      amount: l.amount,
      expense,
      timeEntryId: l.timeEntryIds[0],
    };
  }
  const [head = '', ...rest] = l.description.split('\n').map((x) => x.trim());
  const dash = head.indexOf(' — ');
  const category = dash >= 0 ? head.slice(dash + 3).trim() : head;
  const bought = rest.filter(Boolean).join(' ');
  const detail = [bought && category ? category : '', day].filter(Boolean).join(' · ');
  return {
    key,
    title: bought || category || 'Expense',
    detail,
    amount: l.amount,
    expense,
    expenseId: l.expenseIds?.[0],
  };
}

function count(n: number, noun: string): string {
  return `${n} ${noun}${n === 1 ? '' : 's'}`;
}

/** "a", "a and b", "a, b and c". */
function joinParts(parts: string[]): string {
  return parts.length <= 2 ? parts.join(' and ') : `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;
}

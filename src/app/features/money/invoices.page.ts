import { Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { IonButton, IonContent, IonRefresher, IonRefresherContent, RefresherCustomEvent, ViewDidEnter } from '@ionic/angular/standalone';
import { LucideAngularModule } from 'lucide-angular';
import { MainHeaderComponent } from '../../shared/main-header.component';
import { SkeletonListComponent } from '../../shared/skeleton-list.component';
import { AuthService } from '../../core/auth.service';
import { MoneyService } from '../../core/money.service';
import { Invoice, InvoicePreview, canUseArea, money } from '../../core/models';
import { apiErrorMessage } from '../../shared/initials';
import {
  ALL_UNBILLED_FROM,
  invoiceIsOverdue,
  invoiceMoment,
  invoiceSignedAmount,
  invoiceStatusChipClass,
  invoiceStatusLine,
  invoiceStatusListLabel,
  localToday,
} from './invoice.util';
import { formatDateOnly } from '../../core/dates';

/**
 * Your invoices to the business (the crew's Invoices tab): what's ready to bill, a way to log what you
 * bought, and the invoices you've made. Creating one opens the shared invoice builder.
 */
@Component({
  selector: 'app-invoices',
  imports: [RouterLink, LucideAngularModule, MainHeaderComponent, SkeletonListComponent, IonContent, IonRefresher, IonRefresherContent, IonButton],
  template: `
    <app-main-header title="Invoices"></app-main-header>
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
            <span class="t-secondary t-muted">{{ readyLine() }}</span>
            @if (preview()?.missingRates?.length) {
              <p class="t-secondary t-danger">Some of your time has no rate yet. Ask the business to set your rate.</p>
            }
            <ion-button expand="block" [disabled]="!preview()?.canGenerate" (click)="create()">Create invoice</ion-button>
          }
        </div>

        @if (canLogExpenses()) {
          <div class="manila-card">
            <a class="manila-row" routerLink="/tabs/expenses/new" [queryParams]="{ returnTo: '/tabs/invoices' }">
              <span class="manila-tile"><i-lucide name="receipt" [size]="18"></i-lucide></span>
              <span class="manila-row__text">
                <span class="manila-row__title">Log an expense</span>
                <span class="manila-row__sub">Supplies you bought, with a receipt photo</span>
              </span>
              <i-lucide name="chevron-right" [size]="18" class="t-muted"></i-lucide>
            </a>
          </div>
        }

        @if (listError()) {
          <div class="manila-state"><p>{{ listError() }}</p></div>
        } @else if (invoices().length) {
          <div class="manila-section-head">Your invoices</div>
          <div class="manila-card">
            @for (i of invoices(); track i.id) {
              <a class="manila-row" [routerLink]="['/tabs/invoices', i.id]">
                <span class="manila-row__text">
                  <span class="manila-row__title">Invoice {{ i.displayNumber }}</span>
                  <span class="manila-row__sub manila-invoice-row-meta">
                    <span class="manila-chip manila-chip--status" [class]="invoiceStatusChipClass(i.status, invoiceIsOverdue(i))">
                      {{ invoiceStatusListLabel(i) }}
                    </span>
                    <span>{{ i.status === 'PAID' ? statusLine(i) : sentOn(i) }}</span>
                  </span>
                </span>
                <span class="manila-row__value t-numeric manila-flow--in" [attr.aria-label]="'Money in ' + money(i.total)">{{ signed(i.total) }}</span>
              </a>
            }
          </div>
        }
      }
    </ion-content>
  `,
  styles: [
    `
      /* Ready-to-invoice summary: amount, what it covers, then the button. Only this screen. */
      .ready {
        display: flex;
        flex-direction: column;
        gap: var(--space-2);
      }
      .ready ion-button {
        margin-top: var(--space-2);
      }
    `,
  ],
})
export class InvoicesPage implements ViewDidEnter {
  private readonly moneyService = inject(MoneyService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  readonly money = money;
  readonly invoiceIsOverdue = invoiceIsOverdue;
  readonly invoiceStatusListLabel = invoiceStatusListLabel;
  readonly invoiceStatusChipClass = invoiceStatusChipClass;

  readonly preview = signal<InvoicePreview | null>(null);
  readonly invoices = signal<Invoice[]>([]);
  readonly loading = signal(true);
  readonly previewError = signal<string | null>(null);
  readonly listError = signal<string | null>(null);

  readonly canLogExpenses = computed(() => canUseArea(this.auth.currentUser(), 'expenses'));

  /** "3 visits and 2 expenses, not invoiced yet". */
  readonly readyLine = computed(() => {
    const p = this.preview();
    if (!p) return '';
    const lines = p.projects.reduce((n, g) => n + g.lines.length, 0);
    const parts = [lines ? `${lines} ${lines === 1 ? 'entry' : 'entries'} of work` : '', p.expenses.length ? `${p.expenses.length} ${p.expenses.length === 1 ? 'expense' : 'expenses'}` : ''].filter(Boolean);
    return parts.length ? `${parts.join(' and ')}, not invoiced yet` : 'Nothing to invoice right now';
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

  /** Your own bills to the business are money coming to you. */
  signed(total: string | number): string {
    return invoiceSignedAmount(total, 'in');
  }

  statusLine(i: Invoice): string {
    return invoiceStatusLine(i, 'in');
  }

  /** When it went out (a moment, on the business's calendar), or its issue day (date-only) for a draft. */
  sentOn(i: Invoice): string {
    return i.sentAt ? invoiceMoment(i.sentAt) : formatDateOnly(i.issueDate, { year: true });
  }

  private async load(showSkeleton: boolean): Promise<void> {
    if (showSkeleton) this.loading.set(true);
    const me = this.auth.currentUser()?.id;
    await Promise.all([
      firstValueFrom(this.moneyService.invoicePreview('TENANT', ALL_UNBILLED_FROM, localToday()))
        .then((p) => {
          this.preview.set(p);
          this.previewError.set(null);
        })
        .catch((err) => this.previewError.set(apiErrorMessage(err, 'your unbilled work'))),
      firstValueFrom(this.moneyService.invoices())
        .then((list) => {
          // Invoices you made to the business (an admin opening this screen sees only their own here too).
          this.invoices.set(list.filter((i) => !i.clientId && (!me || (i as Invoice & { createdBy?: { id: string } | null }).createdBy?.id === me)));
          this.listError.set(null);
        })
        .catch((err) => this.listError.set(apiErrorMessage(err, 'your invoices'))),
    ]);
    this.loading.set(false);
  }
}

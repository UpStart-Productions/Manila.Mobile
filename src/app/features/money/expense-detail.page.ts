import { Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { AlertController, IonButton, IonContent, IonSpinner, ToastController, ViewWillEnter } from '@ionic/angular/standalone';
import { LucideAngularModule } from 'lucide-angular';
import { DetailHeaderComponent } from '../../shared/detail-header.component';
import { MenuItem } from '../../core/overlays.service';
import { MoneyService } from '../../core/money.service';
import { AuthService } from '../../core/auth.service';
import { Expense, money, toNumber } from '../../core/models';
import { resolveAssetUrl } from '../../core/asset-url.util';
import { apiErrorMessage } from '../../shared/initials';
import { leaveDeleted, safeInAppReturn } from '../../core/nav';
import { shellFor } from '../../core/shell';
import { formatDay } from '../../core/dates';

/** One expense: amount, receipt, billing status. Edit or delete when it is not locked on an invoice. */
@Component({
  selector: 'app-expense-detail',
  imports: [RouterLink, LucideAngularModule, DetailHeaderComponent, IonContent, IonButton, IonSpinner],
  template: `
    <app-detail-header [backHref]="returnTo" title="Expense" [menu]="menu()"></app-detail-header>
    <ion-content class="manila-list-content">
      @if (expense(); as e) {
        <div class="manila-hero">
          <h1 class="t-numeric">{{ money(e.amount) }}</h1>
          <p class="t-body">{{ e.description }}</p>
          @if (statusChips().length) {
            <div class="manila-chip-row">
              @for (c of statusChips(); track c) {
                <span class="manila-chip manila-chip--outline">{{ c }}</span>
              }
            </div>
          }
        </div>

        @if (receiptSrc()) {
          <div class="manila-card manila-card--pad expense-detail-receipt">
            <img [src]="receiptSrc()!" alt="Receipt or product photo" />
          </div>
        }

        <div class="manila-card manila-card--pad manila-facts">
          <div>Date<span class="manila-facts__value">{{ dateLabel(e.incurredAt) }}</span></div>
          <div>Category<span class="manila-facts__value">{{ e.category || 'None' }}</span></div>
          @if (!isCrew) {
            <div>Project<span class="manila-facts__value">{{ e.project?.name || 'None' }}</span></div>
            @if (e.project?.client; as client) {
              <div>Client<span class="manila-facts__value">{{ client.name }}</span></div>
            }
            <div>Reimburse me<span class="manila-facts__value">{{ e.isReimbursable ? 'Yes' : 'No' }}</span></div>
            <div>Bill to client<span class="manila-facts__value">{{ e.isBillable ? 'Yes' : 'No' }}</span></div>
          }
        </div>

        @if (e.billingInvoice; as inv) {
          <div class="manila-section-head">Client invoice</div>
          <a class="manila-row" [routerLink]="['/tabs/invoices', inv.id]">
            <span class="manila-row__text"><span class="manila-row__title">{{ inv.displayNumber }}</span></span>
            <i-lucide name="chevron-right" [size]="18"></i-lucide>
          </a>
        }
        @if (e.reimbursementInvoice; as inv) {
          <div class="manila-section-head">Your invoice</div>
          <a class="manila-row" [routerLink]="['/tabs/invoices', inv.id]">
            <span class="manila-row__text"><span class="manila-row__title">{{ inv.displayNumber }}</span></span>
            <i-lucide name="chevron-right" [size]="18"></i-lucide>
          </a>
        }

        @if (lockedOnInvoice()) {
          <p class="manila-note manila-page-pad">This expense is on an invoice. Remove it from that invoice on the web before changing the amount, project, or billing flags.</p>
        }

        <div class="manila-page-pad manila-form-actions">
          <ion-button expand="block" (click)="edit()">Edit expense</ion-button>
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
      .expense-detail-receipt img {
        width: 100%;
        max-height: 20rem;
        object-fit: contain;
        border-radius: var(--radius-md);
      }
    `,
  ],
})
export class ExpenseDetailPage implements ViewWillEnter {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly moneyService = inject(MoneyService);
  private readonly alerts = inject(AlertController);
  private readonly toasts = inject(ToastController);
  private readonly auth = inject(AuthService);

  private readonly id = this.route.snapshot.paramMap.get('id') ?? '';
  readonly isCrew = shellFor(this.auth.currentUser()) === 'crew';
  readonly returnTo =
    safeInAppReturn(this.route.snapshot.queryParamMap.get('returnTo')) ?? (this.isCrew ? '/tabs/invoices' : '/tabs/money');

  readonly money = money;
  readonly expense = signal<Expense | null>(null);
  readonly error = signal<string | null>(null);

  readonly receiptSrc = computed(() => resolveAssetUrl(this.expense()?.receiptUrl, 'md'));

  readonly lockedOnInvoice = computed(() => {
    const e = this.expense();
    return !!(e?.billingInvoice || e?.reimbursementInvoice);
  });

  readonly statusChips = computed(() => {
    const e = this.expense();
    if (!e) return [];
    const chips: string[] = [];
    if (e.isReimbursable && e.reimbursementStatus) {
      chips.push(
        {
          NOT_SUBMITTED: 'Not on your invoice yet',
          SUBMITTED: 'On your invoice',
          REIMBURSED: 'Reimbursed',
        }[e.reimbursementStatus],
      );
    }
    if (e.isBillable && e.billingStatus) {
      chips.push(
        {
          UNBILLED: 'Not billed to client yet',
          INVOICED: 'On client invoice',
          PAID: 'Client paid',
        }[e.billingStatus],
      );
    }
    return chips;
  });

  readonly menu = computed<MenuItem[]>(() => {
    const e = this.expense();
    if (!e || e.billingInvoice || e.reimbursementInvoice) return [];
    return [{ label: 'Delete expense', role: 'destructive', handler: () => void this.confirmDelete() }];
  });

  ionViewWillEnter(): void {
    void this.load();
  }

  edit(): void {
    void this.router.navigate(['/tabs/expenses', this.id, 'edit'], {
      queryParams: { returnTo: this.route.snapshot.queryParamMap.get('returnTo') ?? undefined },
    });
  }

  dateLabel(iso: string): string {
    return formatDay(iso, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
  }

  private async load(): Promise<void> {
    try {
      this.expense.set(await firstValueFrom(this.moneyService.expense(this.id)));
      this.error.set(null);
    } catch (err) {
      this.error.set(apiErrorMessage(err, 'this expense'));
    }
  }

  private async confirmDelete(): Promise<void> {
    const e = this.expense();
    if (!e) return;
    const alert = await this.alerts.create({
      header: 'Delete this expense?',
      message: `Remove ${money(toNumber(e.amount))} for "${e.description}"? This cannot be undone.`,
      buttons: [
        { text: 'Cancel', role: 'cancel' },
        {
          text: 'Delete',
          role: 'destructive',
          handler: () => void this.doDelete(),
        },
      ],
    });
    await alert.present();
  }

  private async doDelete(): Promise<void> {
    try {
      await firstValueFrom(this.moneyService.deleteExpense(this.id));
      const t = await this.toasts.create({ message: 'Expense deleted.', duration: 2200, position: 'top' });
      await t.present();
      void leaveDeleted(this.router, `/tabs/expenses/${this.id}`, this.returnTo);
    } catch (err) {
      const t = await this.toasts.create({
        message: (err as { error?: { message?: string } })?.error?.message ?? 'That expense could not be deleted.',
        duration: 2800,
        position: 'top',
        color: 'danger',
      });
      await t.present();
    }
  }
}
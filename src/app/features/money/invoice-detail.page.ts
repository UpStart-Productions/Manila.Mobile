import { Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { AlertController, IonButton, IonContent, IonSpinner, ToastController } from '@ionic/angular/standalone';
import { LucideAngularModule } from 'lucide-angular';
import { DetailHeaderComponent } from '../../shared/detail-header.component';
import { ApiService } from '../../core/api.service';
import { Invoice, money, toNumber } from '../../core/models';
import { apiErrorMessage } from '../../shared/initials';
import { AuthService } from '../../core/auth.service';
import { MoneyService } from '../../core/money.service';
import { shellFor } from '../../core/shell';

interface InvoiceDetail extends Invoice {
  billTo?: 'CLIENT' | 'TENANT';
  billToName?: string | null;
  billToEmail?: string | null;
  notes: string | null;
  subtotal: string | number;
  taxAmount: string | number | null;
  lineItems?: { id: string; description: string; quantity: string | number; unitPrice: string | number; amount: string | number }[];
}

/** One invoice: status, amounts and lines. A draft can be sent from here (to the business, or emailed to the client). */
@Component({
  selector: 'app-invoice-detail',
  imports: [RouterLink, LucideAngularModule, DetailHeaderComponent, IonContent, IonButton, IonSpinner],
  template: `
    <app-detail-header [backHref]="backHref"></app-detail-header>
    <ion-content class="manila-list-content">
      @if (invoice(); as i) {
        <div class="manila-hero">
          <span class="t-secondary t-muted">{{ i.displayNumber }}</span>
          <h1 class="t-numeric">{{ money(i.total) }}</h1>
          <div class="manila-chip-row">
            <span class="manila-chip" [class.manila-chip--alert]="overdue()">{{ statusLabel() }}</span>
            @if (i.client && !isCrew) {
              <a class="manila-chip" [routerLink]="['/tabs/accounts', i.client.id]"><i-lucide name="building-2" [size]="14"></i-lucide>{{ i.client.name }}</a>
            } @else if (i.billToName) {
              <span class="manila-chip manila-chip--outline">To {{ i.billToName }}</span>
            }
          </div>
        </div>
        <div class="manila-card manila-card--pad manila-facts">
          <div>Issued<span class="manila-facts__value">{{ date(i.issueDate) }}</span></div>
          <div>Due<span class="manila-facts__value">{{ i.dueDate ? date(i.dueDate) : 'On receipt' }}</span></div>
          @if (toNumber(i.amountPaid) > 0) {
            <div>Paid<span class="manila-facts__value">{{ money(i.amountPaid) }}</span></div>
            <div>Balance<span class="manila-facts__value">{{ money(toNumber(i.total) - toNumber(i.amountPaid)) }}</span></div>
          }
        </div>
        @if (i.lineItems?.length) {
          <div class="manila-section-head">Items</div>
          <div class="manila-card">
            @for (l of i.lineItems; track l.id) {
              <div class="manila-row">
                <span class="manila-row__text">
                  <span class="t-body">{{ l.description }}</span>
                  <span class="manila-row__sub">{{ toNumber(l.quantity) }} × {{ money(l.unitPrice) }}</span>
                </span>
                <span class="manila-row__value">{{ money(l.amount) }}</span>
              </div>
            }
            <div class="manila-row manila-row--total"><span class="manila-row__text manila-row__title">Total</span><span class="manila-row__value">{{ money(i.total) }}</span></div>
          </div>
        }
        @if (i.notes) {
          <div class="manila-section-head">Notes</div>
          <div class="manila-card manila-card--pad t-body t-pre">{{ i.notes }}</div>
        }
        @if (i.status === 'DRAFT') {
          @if (sendError()) {
            <p class="manila-error">{{ sendError() }}</p>
          }
          <div class="manila-page-pad manila-form-actions">
            <ion-button expand="block" [disabled]="sending()" (click)="send()">
              @if (sending()) { <ion-spinner name="crescent"></ion-spinner> } @else { {{ i.billTo === 'TENANT' ? 'Send to ' + (i.billToName || 'the business') : 'Email to client' }} }
            </ion-button>
          </div>
        }
      } @else if (error()) {
        <div class="manila-state"><p>{{ error() }}</p></div>
      } @else {
        <div class="manila-state"><p>Loading…</p></div>
      }
    </ion-content>
  `,
})
export class InvoiceDetailPage {
  private readonly api = inject(ApiService);
  private readonly id = inject(ActivatedRoute).snapshot.paramMap.get('id') ?? '';
  private readonly moneyService = inject(MoneyService);
  private readonly alerts = inject(AlertController);
  private readonly toasts = inject(ToastController);
  readonly isCrew = shellFor(inject(AuthService).currentUser()) === 'crew';
  readonly backHref = this.isCrew ? '/tabs/invoices' : '/tabs/money';
  readonly sending = signal(false);
  readonly sendError = signal<string | null>(null);

  readonly money = money;
  readonly toNumber = toNumber;
  readonly invoice = signal<InvoiceDetail | null>(null);
  readonly error = signal<string | null>(null);

  readonly overdue = computed(() => {
    const i = this.invoice();
    return !!i && i.status === 'SENT' && !!i.dueDate && new Date(i.dueDate).getTime() < Date.now() - 86400000;
  });

  readonly statusLabel = computed(() => {
    const i = this.invoice();
    if (!i) return '';
    if (this.overdue()) return 'Overdue';
    return { DRAFT: i.billTo === 'TENANT' ? 'Not sent' : 'Draft', SENT: 'Sent', PAID: 'Paid', VOID: 'Void' }[i.status];
  });

  constructor() {
    firstValueFrom(this.api.get<InvoiceDetail>(`/invoices/${this.id}`))
      .then((i) => this.invoice.set(i))
      .catch((err) => this.error.set(apiErrorMessage(err, 'this invoice')));
  }

  /**
   * Send a draft, after one confirmation. To the business: it's finalized and lands in Manila for the admins.
   * To a client: emailed (with the PDF) to the invoice's bill-to email.
   */
  async send(): Promise<void> {
    const i = this.invoice();
    if (!i) return;
    const toBusiness = i.billTo === 'TENANT';
    if (!toBusiness && !i.billToEmail) {
      this.sendError.set('This invoice has no email to send to. Add one in Manila on the web.');
      return;
    }
    const alert = await this.alerts.create({
      header: toBusiness ? 'Send this invoice?' : 'Email this invoice?',
      message: toBusiness
        ? `This finalizes invoice ${i.displayNumber} for ${money(i.total)} and sends it to ${i.billToName || 'the business'}. You can't change it after.`
        : `Invoice ${i.displayNumber} for ${money(i.total)} goes to ${i.billToEmail}.`,
      buttons: [
        { text: 'Cancel', role: 'cancel' },
        { text: 'Send', handler: () => void this.doSend(toBusiness, i) },
      ],
    });
    await alert.present();
  }

  private async doSend(toBusiness: boolean, i: InvoiceDetail): Promise<void> {
    this.sending.set(true);
    this.sendError.set(null);
    try {
      if (toBusiness) {
        await firstValueFrom(this.moneyService.markInvoiceSent(i.id));
      } else {
        const res = await firstValueFrom(this.moneyService.emailInvoice(i.id, i.billToEmail!, i.billToName ?? undefined));
        if (!res.sent) throw { error: { message: res.error ?? 'The email did not go out. Try again.' } };
      }
      this.invoice.set(await firstValueFrom(this.api.get<InvoiceDetail>(`/invoices/${this.id}`)));
      const t = await this.toasts.create({ message: 'Invoice sent.', duration: 2400, position: 'top' });
      await t.present();
    } catch (err) {
      this.sendError.set((err as { error?: { message?: string } })?.error?.message ?? 'That did not send. Try again.');
    } finally {
      this.sending.set(false);
    }
  }

  date(iso: string): string {
    return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
  }

}

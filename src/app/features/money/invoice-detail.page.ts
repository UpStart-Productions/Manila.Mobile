import { Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { AlertController, IonButton, IonContent, IonSpinner, ToastController, ViewWillEnter } from '@ionic/angular/standalone';
import { DetailHeaderComponent } from '../../shared/detail-header.component';
import { money, toNumber } from '../../core/models';
import { apiErrorMessage } from '../../shared/initials';
import { AuthService } from '../../core/auth.service';
import { InvoiceDetailResponse, MoneyService } from '../../core/money.service';
import { shellFor } from '../../core/shell';
import { leaveDeleted } from '../../core/nav';
import { formatDateOnly } from '../../core/dates';
import {
  invoiceFlow,
  invoiceHeadline,
  invoiceIsOverdue,
  invoiceParty,
  invoiceStatusChipClass,
  invoiceStatusLine,
  invoiceStatusListLabel,
} from './invoice.util';
import { InvoicePartyAvatarComponent } from './invoice-party-avatar.component';
import { canDeleteInvoice, canEditInvoice, canSendInvoice } from './invoice-access';
import { isSampleId } from '../../core/sample-money';
import { RichContentComponent } from '../../shared/rich-text/rich-content.component';

/** One invoice: status, amounts and lines. Drafts can be sent, edited, or deleted when allowed. */
@Component({
  selector: 'app-invoice-detail',
  imports: [RouterLink, DetailHeaderComponent, InvoicePartyAvatarComponent, RichContentComponent, IonContent, IonButton, IonSpinner],
  template: `
    <app-detail-header [backHref]="backHref" [title]="invoice()?.displayNumber ?? ''"></app-detail-header>
    <ion-content class="manila-list-content">
      @if (invoice(); as i) {
        @if (statement(); as st) {
          <!-- One line: who it's with and which way the money goes, status on the right. The number is in the title;
               the amount is the invoice's own total below (no sign: an invoice is for $200, paying it is spending). -->
          <div class="manila-hero">
            @if (i.client && !isCrew) {
              <a class="manila-invoice-party" [routerLink]="['/tabs/accounts', i.client.id]">
                <app-invoice-party-avatar [party]="st.party" [flow]="st.flow" size="lg"></app-invoice-party-avatar>
                <span class="manila-row__text">
                  <span class="manila-row__title">{{ st.headline }}</span>
                  <span class="manila-row__sub" [class.t-danger]="overdue()">{{ st.statusLine }}</span>
                </span>
                <span class="manila-chip manila-chip--status" [class]="invoiceStatusChipClass(i.status, overdue())">{{ invoiceStatusListLabel(i) }}</span>
              </a>
            } @else {
              <div class="manila-invoice-party">
                <app-invoice-party-avatar [party]="st.party" [flow]="st.flow" size="lg"></app-invoice-party-avatar>
                <span class="manila-row__text">
                  <span class="manila-row__title">{{ st.headline }}</span>
                  <span class="manila-row__sub" [class.t-danger]="overdue()">{{ st.statusLine }}</span>
                </span>
                <span class="manila-chip manila-chip--status" [class]="invoiceStatusChipClass(i.status, overdue())">{{ invoiceStatusListLabel(i) }}</span>
              </div>
            }
          </div>
        }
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
          <div class="manila-card manila-card--pad">
            <app-rich-content [content]="i.notes" />
          </div>
        }
        @if (isSample()) {
          <p class="manila-note manila-page-pad">Sample invoice for testing. It isn't saved anywhere; turn sample data off in More.</p>
        }
        @if (sendError()) {
          <p class="manila-error manila-page-pad">{{ sendError() }}</p>
        }
        <div class="manila-page-pad manila-form-actions">
          @if (canEdit()) {
            <ion-button expand="block" fill="outline" (click)="edit()">Edit invoice</ion-button>
          }
          @if (canSend()) {
            <ion-button expand="block" [disabled]="sending()" (click)="send()">
              @if (sending()) { <ion-spinner name="crescent"></ion-spinner> } @else { {{ i.billTo === 'TENANT' ? 'Send to ' + (i.billToName || 'the business') : 'Email to client' }} }
            </ion-button>
          }
          @if (canDelete()) {
            <ion-button fill="clear" color="danger" expand="block" (click)="confirmDelete()">Delete invoice</ion-button>
          }
        </div>
      } @else if (error()) {
        <div class="manila-state"><p>{{ error() }}</p></div>
      } @else {
        <div class="manila-state"><p>Loading…</p></div>
      }
    </ion-content>
  `,
})
export class InvoiceDetailPage implements ViewWillEnter {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly moneyService = inject(MoneyService);
  private readonly alerts = inject(AlertController);
  private readonly toasts = inject(ToastController);
  private readonly auth = inject(AuthService);
  private readonly id = this.route.snapshot.paramMap.get('id') ?? '';

  readonly isCrew = shellFor(this.auth.currentUser()) === 'crew';
  readonly backHref = this.isCrew ? '/tabs/invoices' : '/tabs/money';
  readonly sending = signal(false);
  readonly sendError = signal<string | null>(null);

  readonly money = money;
  readonly toNumber = toNumber;
  readonly invoice = signal<InvoiceDetailResponse | null>(null);
  readonly error = signal<string | null>(null);

  /** Which way the money goes for you and who's on the other side. */
  readonly statement = computed(() => {
    const i = this.invoice();
    if (!i) return null;
    const user = this.auth.currentUser();
    // Detail lines carry no project; the party comes from the client, the bill-to name or the creator.
    const view = { ...i, lineItems: undefined, createdBy: i.attribution?.createdBy ?? i.createdBy ?? null };
    const flow = invoiceFlow(view, user);
    const party = invoiceParty(view, user);
    return {
      flow,
      party,
      headline: invoiceHeadline(party, flow),
      statusLine: invoiceStatusLine(i, flow),
    };
  });

  readonly overdue = computed(() => {
    const i = this.invoice();
    return !!i && invoiceIsOverdue(i);
  });

  readonly isSample = computed(() => isSampleId(this.invoice()?.id));

  readonly canEdit = computed(() => {
    const i = this.invoice();
    return !!i && !isSampleId(i.id) && canEditInvoice(this.auth.currentUser(), i);
  });

  readonly canSend = computed(() => {
    const i = this.invoice();
    return !!i && !isSampleId(i.id) && canSendInvoice(this.auth.currentUser(), i);
  });

  readonly canDelete = computed(() => {
    const i = this.invoice();
    return !!i && !isSampleId(i.id) && canDeleteInvoice(this.auth.currentUser(), i);
  });

  readonly invoiceStatusListLabel = invoiceStatusListLabel;
  readonly invoiceStatusChipClass = invoiceStatusChipClass;

  ionViewWillEnter(): void {
    void this.load();
  }

  edit(): void {
    void this.router.navigate(['/tabs/invoices', this.id, 'edit']);
  }

  /**
   * Send a draft, after one confirmation. To the business: it's finalized and lands in Manila for the admins.
   * To a client: emailed (with the PDF) to the invoice's bill-to email.
   */
  async send(): Promise<void> {
    const i = this.invoice();
    if (!i || !canSendInvoice(this.auth.currentUser(), i)) return;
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

  private async doSend(toBusiness: boolean, i: InvoiceDetailResponse): Promise<void> {
    this.sending.set(true);
    this.sendError.set(null);
    try {
      if (toBusiness) {
        await firstValueFrom(this.moneyService.markInvoiceSent(i.id));
      } else {
        const res = await firstValueFrom(this.moneyService.emailInvoice(i.id, i.billToEmail!, i.billToName ?? undefined));
        if (!res.sent) throw { error: { message: res.error ?? 'The email did not go out. Try again.' } };
      }
      await this.load();
      const t = await this.toasts.create({ message: 'Invoice sent.', duration: 2400, position: 'top' });
      await t.present();
    } catch (err) {
      this.sendError.set((err as { error?: { message?: string } })?.error?.message ?? 'That did not send. Try again.');
    } finally {
      this.sending.set(false);
    }
  }

  async confirmDelete(): Promise<void> {
    const i = this.invoice();
    if (!i || !canDeleteInvoice(this.auth.currentUser(), i)) return;
    const sent = i.status !== 'DRAFT';
    const alert = await this.alerts.create({
      header: 'Delete this invoice?',
      message: sent
        ? `Delete ${i.displayNumber}? This cannot be undone.`
        : `Delete draft ${i.displayNumber} for ${money(i.total)}? This cannot be undone.`,
      buttons: [
        { text: 'Cancel', role: 'cancel' },
        { text: 'Delete', role: 'destructive', handler: () => void this.doDelete() },
      ],
    });
    await alert.present();
  }

  private async doDelete(): Promise<void> {
    try {
      await firstValueFrom(this.moneyService.deleteInvoice(this.id));
      const t = await this.toasts.create({ message: 'Invoice deleted.', duration: 2200, position: 'top' });
      await t.present();
      void leaveDeleted(this.router, `/tabs/invoices/${this.id}`, this.backHref);
    } catch (err) {
      const t = await this.toasts.create({
        message: (err as { error?: { message?: string } })?.error?.message ?? 'That invoice could not be deleted.',
        duration: 2800,
        position: 'top',
        color: 'danger',
      });
      await t.present();
    }
  }

  private async load(): Promise<void> {
    try {
      this.invoice.set(await firstValueFrom(this.moneyService.invoice(this.id)));
      this.error.set(null);
    } catch (err) {
      this.error.set(apiErrorMessage(err, 'this invoice'));
    }
  }

  /** Issue and due dates are date-only values: shown by their stored day. */
  date(iso: string): string {
    return formatDateOnly(iso, { year: true });
  }
}
import { Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { IonContent } from '@ionic/angular/standalone';
import { Browser } from '@capacitor/browser';
import { LucideAngularModule } from 'lucide-angular';
import { DetailHeaderComponent } from '../../shared/detail-header.component';
import { ApiService } from '../../core/api.service';
import { MenuItem } from '../../core/overlays.service';
import { Invoice, money, toNumber } from '../../core/models';
import { WEB_APP_URL } from '../../core/record-links';
import { apiErrorMessage } from '../../shared/initials';

interface InvoiceDetail extends Invoice {
  notes: string | null;
  subtotal: string | number;
  taxAmount: string | number | null;
  lineItems?: { id: string; description: string; quantity: string | number; unitPrice: string | number; amount: string | number }[];
}

/** One invoice: status, amounts and lines. Sending, payments and the PDF stay on the web for now. */
@Component({
  selector: 'app-invoice-detail',
  imports: [RouterLink, LucideAngularModule, DetailHeaderComponent, IonContent],
  template: `
    <app-detail-header backHref="/tabs/money" [menu]="menu" [menuTitle]="invoice()?.displayNumber"
      primaryLabel="Open on web" primaryIcon="arrow-up-right" (primary)="openWeb()"></app-detail-header>
    <ion-content class="manila-list-content">
      @if (invoice(); as i) {
        <div class="manila-hero">
          <p class="eyebrow">{{ i.displayNumber }}</p>
          <h1>{{ money(i.total) }}</h1>
          <div class="manila-chip-row">
            <span class="manila-chip" [class.overdue]="overdue()">{{ statusLabel() }}</span>
            @if (i.client) {
              <a class="manila-chip" [routerLink]="['/accounts', i.client.id]"><i-lucide name="building-2" [size]="14"></i-lucide>{{ i.client.name }}</a>
            }
          </div>
        </div>
        <div class="manila-card facts">
          <div><span>Issued</span><strong>{{ date(i.issueDate) }}</strong></div>
          <div><span>Due</span><strong>{{ i.dueDate ? date(i.dueDate) : 'On receipt' }}</strong></div>
          @if (toNumber(i.amountPaid) > 0) {
            <div><span>Paid</span><strong>{{ money(i.amountPaid) }}</strong></div>
            <div><span>Balance</span><strong>{{ money(toNumber(i.total) - toNumber(i.amountPaid)) }}</strong></div>
          }
        </div>
        @if (i.lineItems?.length) {
          <div class="manila-section-label">Items</div>
          <div class="manila-card">
            @for (l of i.lineItems; track l.id) {
              <div class="line">
                <span class="line-text">{{ l.description }}<small>{{ toNumber(l.quantity) }} × {{ money(l.unitPrice) }}</small></span>
                <strong>{{ money(l.amount) }}</strong>
              </div>
            }
            <div class="line total"><span>Total</span><strong>{{ money(i.total) }}</strong></div>
          </div>
        }
        @if (i.notes) {
          <div class="manila-section-label">Notes</div>
          <div class="manila-card notes">{{ i.notes }}</div>
        }
      } @else if (error()) {
        <div class="manila-state"><p>{{ error() }}</p></div>
      } @else {
        <div class="manila-state"><p>Loading…</p></div>
      }
    </ion-content>
  `,
  styles: [
    `
      .eyebrow {
        margin: 0 !important;
        font-weight: 600;
        color: var(--manila-text-muted);
      }
      .overdue {
        background: var(--manila-coral-50) !important;
        color: var(--manila-coral-dark) !important;
      }
      .facts {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 0.75rem;
        padding: 1rem;
      }
      .facts div {
        display: flex;
        flex-direction: column;
      }
      .facts span {
        font-size: 0.8125rem;
        color: var(--manila-text-muted);
      }
      .facts strong {
        color: var(--manila-navy);
      }
      .line {
        display: flex;
        justify-content: space-between;
        gap: 0.75rem;
        padding: 0.75rem 1rem;
        border-bottom: 1px solid var(--manila-border);
      }
      .line:last-child {
        border-bottom: 0;
      }
      .line-text {
        display: flex;
        flex-direction: column;
        color: var(--manila-navy-text);
      }
      .line-text small {
        color: var(--manila-text-muted);
      }
      .total {
        background: var(--manila-ocean-50);
      }
      .notes {
        padding: 1rem;
        white-space: pre-wrap;
      }
    `,
  ],
})
export class InvoiceDetailPage {
  private readonly api = inject(ApiService);
  private readonly id = inject(ActivatedRoute).snapshot.paramMap.get('id') ?? '';

  readonly money = money;
  readonly toNumber = toNumber;
  readonly invoice = signal<InvoiceDetail | null>(null);
  readonly error = signal<string | null>(null);

  readonly menu: MenuItem[] = [{ label: 'Open in Manila on the web', handler: () => this.openWeb() }];

  readonly overdue = computed(() => {
    const i = this.invoice();
    return !!i && i.status === 'SENT' && !!i.dueDate && new Date(i.dueDate).getTime() < Date.now() - 86400000;
  });

  readonly statusLabel = computed(() => {
    const i = this.invoice();
    if (!i) return '';
    if (this.overdue()) return 'Overdue';
    return { DRAFT: 'Draft', SENT: 'Sent', PAID: 'Paid', VOID: 'Void' }[i.status];
  });

  constructor() {
    firstValueFrom(this.api.get<InvoiceDetail>(`/invoices/${this.id}`))
      .then((i) => this.invoice.set(i))
      .catch((err) => this.error.set(apiErrorMessage(err, 'this invoice')));
  }

  date(iso: string): string {
    return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
  }

  openWeb(): void {
    void Browser.open({ url: `${WEB_APP_URL}/invoices/${this.id}` });
  }
}

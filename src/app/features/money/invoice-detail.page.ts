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
          <span class="t-secondary t-muted">{{ i.displayNumber }}</span>
          <h1 class="t-numeric">{{ money(i.total) }}</h1>
          <div class="manila-chip-row">
            <span class="manila-chip" [class.manila-chip--alert]="overdue()">{{ statusLabel() }}</span>
            @if (i.client) {
              <a class="manila-chip" [routerLink]="['/accounts', i.client.id]"><i-lucide name="building-2" [size]="14"></i-lucide>{{ i.client.name }}</a>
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

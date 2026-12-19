import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { IonContent, IonRefresher, IonRefresherContent, RefresherCustomEvent, ViewWillEnter } from '@ionic/angular/standalone';
import { LucideAngularModule } from 'lucide-angular';
import { DetailHeaderComponent } from '../../shared/detail-header.component';
import { SkeletonListComponent } from '../../shared/skeleton-list.component';
import { AuthService } from '../../core/auth.service';
import { MoneyService } from '../../core/money.service';
import { Invoice, money } from '../../core/models';
import { formatDateOnly } from '../../core/dates';
import { apiErrorMessage } from '../../shared/initials';
import { invoiceIsOverdue, invoiceMoment, invoiceSignedAmount, invoiceStatusChipClass, invoiceStatusLine, invoiceStatusListLabel } from './invoice.util';

/** Invoices you've sent the business, newest first. Your bills are money coming to you: + in green. */
@Component({
  selector: 'app-my-invoices',
  imports: [RouterLink, LucideAngularModule, DetailHeaderComponent, SkeletonListComponent, IonContent, IonRefresher, IonRefresherContent],
  template: `
    <app-detail-header backHref="/tabs/invoices" title="Your invoices"></app-detail-header>
    <ion-content class="manila-list-content">
      <ion-refresher slot="fixed" (ionRefresh)="refresh($event)"><ion-refresher-content></ion-refresher-content></ion-refresher>
      @if (loading()) {
        <app-skeleton-list [rows]="5"></app-skeleton-list>
      } @else if (error()) {
        <div class="manila-state"><p>{{ error() }}</p></div>
      } @else if (!invoices().length) {
        <div class="manila-state">
          <div class="manila-state-icon"><i-lucide name="file-text" [size]="26"></i-lucide></div>
          <h2>No invoices yet</h2>
          <p>When there's work or expenses ready, create one from the Money tab.</p>
        </div>
      } @else {
        <div class="manila-card">
          @for (i of invoices(); track i.id) {
            <a class="manila-row" [routerLink]="['/tabs/invoices', i.id]">
              <span class="manila-row__text">
                <span class="manila-row__title">Invoice {{ i.displayNumber }}</span>
                <span class="manila-row__sub manila-invoice-row-meta">
                  <span class="manila-chip manila-chip--status" [class]="invoiceStatusChipClass(i.status, invoiceIsOverdue(i))">{{ invoiceStatusListLabel(i) }}</span>
                  <span>{{ i.status === 'PAID' ? statusLine(i) : sentOn(i) }}</span>
                </span>
              </span>
              <span class="manila-row__value t-numeric manila-flow--in" [attr.aria-label]="'Money in ' + money(i.total)">{{ signed(i.total) }}</span>
            </a>
          }
        </div>
      }
    </ion-content>
  `,
})
export class MyInvoicesPage implements ViewWillEnter {
  private readonly moneyService = inject(MoneyService);
  private readonly auth = inject(AuthService);

  readonly money = money;
  readonly invoiceIsOverdue = invoiceIsOverdue;
  readonly invoiceStatusListLabel = invoiceStatusListLabel;
  readonly invoiceStatusChipClass = invoiceStatusChipClass;
  readonly invoices = signal<Invoice[]>([]);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);

  ionViewWillEnter(): void {
    void this.load();
  }

  async refresh(event: RefresherCustomEvent): Promise<void> {
    await this.load();
    await event.target.complete();
  }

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

  private async load(): Promise<void> {
    try {
      this.invoices.set(myBillsToBusiness(await firstValueFrom(this.moneyService.invoices()), this.auth.currentUser()?.id));
      this.error.set(null);
    } catch (err) {
      this.error.set(apiErrorMessage(err, 'your invoices'));
    } finally {
      this.loading.set(false);
    }
  }
}

/** Invoices you made to the business (an admin opening this sees only their own, too). */
export function myBillsToBusiness(list: Invoice[], me: string | undefined): Invoice[] {
  return list.filter((i) => i.billTo === 'TENANT' && (!me || (i.createdById ?? i.createdBy?.id) === me));
}

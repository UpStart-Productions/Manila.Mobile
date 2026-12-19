import { Component, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import {
  AlertController,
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
  RefresherCustomEvent,
  ToastController,
  ViewWillEnter,
} from '@ionic/angular/standalone';
import { LucideAngularModule } from 'lucide-angular';
import { DetailHeaderComponent } from '../../shared/detail-header.component';
import { SkeletonListComponent } from '../../shared/skeleton-list.component';
import { AuthService } from '../../core/auth.service';
import { MoneyService } from '../../core/money.service';
import { Invoice, money } from '../../core/models';
import { formatDateOnly } from '../../core/dates';
import { apiErrorMessage } from '../../shared/initials';
import { fadeOutSlidingRow, slidingFromEvent } from '../../shared/swipe-remove';
import { invoiceIsOverdue, invoiceMoment, invoiceSignedAmount, invoiceStatusChipClass, invoiceStatusLine, invoiceStatusListLabel } from './invoice.util';
import { canDeleteInvoice as invoiceCanDelete } from './invoice-access';

/** Invoices you've sent the business, newest first. Your bills are money coming to you: + in green. */
@Component({
  selector: 'app-my-invoices',
  imports: [
    LucideAngularModule,
    DetailHeaderComponent,
    SkeletonListComponent,
    IonContent,
    IonRefresher,
    IonRefresherContent,
    IonList,
    IonItemSliding,
    IonItem,
    IonLabel,
    IonItemOptions,
    IonItemOption,
    IonIcon,
  ],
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
          <ion-list lines="none">
            @for (i of invoices(); track i.id) {
              @if (canDelete(i)) {
                <ion-item-sliding>
                  <ion-item lines="full" [button]="true" [detail]="false" (click)="open(i.id)">
                    <ion-label class="ion-text-wrap">
                      <div class="manila-row__title">Invoice {{ i.displayNumber }}</div>
                      <div class="manila-row__sub manila-invoice-row-meta">
                        <span class="manila-chip manila-chip--status" [class]="invoiceStatusChipClass(i.status, invoiceIsOverdue(i))">{{ invoiceStatusListLabel(i) }}</span>
                        <span>{{ i.status === 'PAID' ? statusLine(i) : sentOn(i) }}</span>
                      </div>
                    </ion-label>
                    <span slot="end" class="manila-row__value t-numeric manila-flow--in" [attr.aria-label]="'Money in ' + money(i.total)">{{ signed(i.total) }}</span>
                  </ion-item>
                  <ion-item-options slot="end">
                    <ion-item-option color="danger" aria-label="Delete" (click)="swipeDelete(i, $event)">
                      <ion-icon slot="icon-only" name="trash"></ion-icon>
                    </ion-item-option>
                  </ion-item-options>
                </ion-item-sliding>
              } @else {
                <ion-item lines="full" [button]="true" [detail]="false" (click)="open(i.id)">
                  <ion-label class="ion-text-wrap">
                    <div class="manila-row__title">Invoice {{ i.displayNumber }}</div>
                    <div class="manila-row__sub manila-invoice-row-meta">
                      <span class="manila-chip manila-chip--status" [class]="invoiceStatusChipClass(i.status, invoiceIsOverdue(i))">{{ invoiceStatusListLabel(i) }}</span>
                      <span>{{ i.status === 'PAID' ? statusLine(i) : sentOn(i) }}</span>
                    </div>
                  </ion-label>
                  <span slot="end" class="manila-row__value t-numeric manila-flow--in" [attr.aria-label]="'Money in ' + money(i.total)">{{ signed(i.total) }}</span>
                </ion-item>
              }
            }
          </ion-list>
        </div>
      }
    </ion-content>
  `,
})
export class MyInvoicesPage implements ViewWillEnter {
  private readonly moneyService = inject(MoneyService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly alerts = inject(AlertController);
  private readonly toasts = inject(ToastController);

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

  canDelete(i: Invoice): boolean {
    return invoiceCanDelete(this.auth.currentUser(), i);
  }

  open(id: string): void {
    void this.router.navigate(['/tabs/invoices', id]);
  }

  signed(total: string | number): string {
    return invoiceSignedAmount(total, 'in');
  }

  statusLine(i: Invoice): string {
    return invoiceStatusLine(i, 'in');
  }

  sentOn(i: Invoice): string {
    return i.sentAt ? invoiceMoment(i.sentAt) : formatDateOnly(i.issueDate, { year: true });
  }

  async swipeDelete(i: Invoice, event: Event): Promise<void> {
    event.stopPropagation();
    if (!this.canDelete(i)) return;
    const sliding = slidingFromEvent(event);
    const alert = await this.alerts.create({
      header: 'Delete this invoice?',
      message: `Delete draft ${i.displayNumber} for ${money(i.total)}? This cannot be undone.`,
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
    const snapshot = this.invoices();
    this.invoices.update((list) => list.filter((x) => x.id !== i.id));
    try {
      await firstValueFrom(this.moneyService.deleteInvoice(i.id));
      const t = await this.toasts.create({ message: 'Invoice deleted.', duration: 2200, position: 'top' });
      await t.present();
    } catch (err) {
      this.invoices.set(snapshot);
      const t = await this.toasts.create({
        message: apiErrorMessage(err, 'this invoice'),
        duration: 2800,
        position: 'top',
        color: 'danger',
      });
      await t.present();
    }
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
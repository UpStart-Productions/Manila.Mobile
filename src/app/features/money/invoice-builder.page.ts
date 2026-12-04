import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import {
  AlertController,
  IonButton,
  IonContent,
  IonItem,
  IonItemOption,
  IonItemOptions,
  IonItemSliding,
  IonIcon,
  IonLabel,
  IonList,
  IonSegment,
  IonSegmentButton,
  IonSpinner,
  IonToggle,
  ViewDidEnter,
} from '@ionic/angular/standalone';
import { LucideAngularModule } from 'lucide-angular';
import { DetailHeaderComponent } from '../../shared/detail-header.component';
import { DateFieldComponent } from '../../shared/sheets/date-field.component';
import { PickerFieldComponent } from '../../shared/sheets/picker-field.component';
import { PickOption } from '../../shared/sheets/picker-sheet.component';
import { AuthService } from '../../core/auth.service';
import { AccountsService } from '../../core/accounts.service';
import { MoneyService } from '../../core/money.service';
import { Account, InvoiceBillTo, InvoiceLinePayload, InvoicePreview, InvoicePreviewLine, canUseArea, money } from '../../core/models';
import { shellFor } from '../../core/shell';
import { TenantService } from '../../core/tenant.service';
import { apiErrorMessage } from '../../shared/initials';
import { ALL_UNBILLED_FROM, invoiceWorkLineDate, invoiceWorkLineDetail, localToday } from './invoice.util';
import { fadeOutSlidingRow, slidingFromEvent } from '../../shared/swipe-remove';

/**
 * The one invoice builder in the app, for everyone:
 *  - TENANT: a person bills the business for their own work (crew, contractors). Their unbilled time and reimbursable
 *    expenses. Flat-fee visits come in as 1 × the flat pay.
 *  - CLIENT: the business bills a client from the team's billable time and the client's billable expenses.
 * Pick the work (everything through today, or a date range), swipe to remove lines that shouldn't go on it, save.
 * Sending happens on the invoice's own screen, with one confirmation.
 */
@Component({
  selector: 'app-invoice-builder',
  imports: [
    LucideAngularModule,
    DetailHeaderComponent,
    PickerFieldComponent,
    DateFieldComponent,
    IonContent,
    IonSegment,
    IonSegmentButton,
    IonLabel,
    IonList,
    IonItem,
    IonItemSliding,
    IonItemOptions,
    IonItemOption,
    IonIcon,
    IonButton,
    IonSpinner,
    IonToggle,
  ],
  template: `
    <app-detail-header [backHref]="backHref()" title="New invoice"></app-detail-header>
    <ion-content class="manila-list-content">
      @if (canChooseBillTo()) {
        <div class="manila-card manila-form">
          @if (billTo() === 'CLIENT') {
            <app-picker-field label="Client" title="Bill which client?" [options]="clientOptions()" [value]="clientId()" (valueChange)="setClient($event)"></app-picker-field>
          }
          <div class="manila-field manila-field--row">
            <span class="manila-field__label">Send invoice to {{ businessName() }}</span>
            <ion-toggle [checked]="billTo() === 'TENANT'" (ionChange)="setBillTo($any($event).detail.checked ? 'TENANT' : 'CLIENT')"></ion-toggle>
          </div>
        </div>
      }

      <div class="manila-segment">
        <ion-segment [value]="range()" (ionChange)="setRange($any($event).detail.value)">
          <ion-segment-button value="all"><ion-label>Through today</ion-label></ion-segment-button>
          <ion-segment-button value="custom"><ion-label>Date range</ion-label></ion-segment-button>
        </ion-segment>
      </div>
      @if (range() === 'custom') {
        <div class="manila-page-pad invoice-builder-dates">
          <app-date-field label="From" [value]="from()" (valueChange)="setFrom($event)"></app-date-field>
          <app-date-field label="To" [value]="to()" (valueChange)="setTo($event)"></app-date-field>
        </div>
      }

      @if (loading()) {
        <div class="manila-state"><ion-spinner name="crescent"></ion-spinner></div>
      } @else if (loadError()) {
        <div class="manila-state"><p>{{ loadError() }}</p></div>
      } @else if (preview(); as p) {
        @if (p.missingRates.length) {
          <p class="manila-error">{{ p.missingRates.length }} time {{ p.missingRates.length === 1 ? 'entry has' : 'entries have' }} no rate, so {{ p.missingRates.length === 1 ? 'it is' : 'they are' }} left off. {{ billTo() === 'TENANT' ? 'Ask the business to set your rate.' : 'Set a rate in Manila on the web.' }}</p>
        }
        @if (workLines().length) {
          <div class="manila-section-head">Work <span class="count-badge">{{ visibleWorkLines().length }}</span></div>
          <ion-list class="invoice-builder-lines" lines="full" [inset]="true">
            @for (l of visibleWorkLines(); track lineKey(l)) {
              <ion-item-sliding>
                <ion-item lines="full" [detail]="false">
                  <ion-label class="ion-text-wrap manila-row--stacked">
                    <div class="manila-row__head">
                      <span class="manila-row__head-lead t-body-strong">{{ invoiceWorkLineDate(l) }}</span>
                      <span class="manila-row__value t-numeric">{{ money(l.amount) }}</span>
                    </div>
                    <p class="manila-row__body t-secondary">{{ invoiceWorkLineDetail(l, money) }}</p>
                  </ion-label>
                </ion-item>
                <ion-item-options slot="end">
                  <ion-item-option class="manila-item-option--dismiss" aria-label="Remove from invoice" (click)="askRemoveLine(l, $event)">
                    <ion-icon slot="icon-only" name="close"></ion-icon>
                  </ion-item-option>
                </ion-item-options>
              </ion-item-sliding>
            }
          </ion-list>
        }
        @if (p.expenses.length) {
          <div class="manila-section-head">Expenses <span class="count-badge">{{ visibleExpenses().length }}</span></div>
          <ion-list class="invoice-builder-lines" lines="full" [inset]="true">
            @for (l of visibleExpenses(); track lineKey(l)) {
              <ion-item-sliding>
                <ion-item lines="full" [detail]="false">
                  <ion-label class="ion-text-wrap manila-row--stacked">
                    <div class="manila-row__head">
                      <span class="manila-row__head-lead t-body-strong">{{ invoiceWorkLineDate(l) }}</span>
                      <span class="manila-row__value t-numeric">{{ money(l.amount) }}</span>
                    </div>
                    <p class="manila-row__body t-secondary">{{ invoiceWorkLineDetail(l, money) }}</p>
                  </ion-label>
                </ion-item>
                <ion-item-options slot="end">
                  <ion-item-option class="manila-item-option--dismiss" aria-label="Remove from invoice" (click)="askRemoveLine(l, $event)">
                    <ion-icon slot="icon-only" name="close"></ion-icon>
                  </ion-item-option>
                </ion-item-options>
              </ion-item-sliding>
            }
          </ion-list>
        }
        @if (!workLines().length && !p.expenses.length) {
          <p class="manila-note">No unbilled work or expenses {{ range() === 'all' ? 'yet' : 'in these dates' }}.</p>
        }
      }

      @if (canLogExpenses()) {
        <div class="manila-page-pad">
          <button type="button" class="manila-btn manila-btn--soft manila-btn--block" (click)="logExpense()">
            <i-lucide name="receipt" [size]="18"></i-lucide>Log an expense
          </button>
        </div>
      }

      <div class="invoice-builder-total">
        <div class="manila-card">
          <div class="manila-row manila-row--total">
            <span class="manila-row__text manila-row__title">Total</span>
            <span class="manila-row__value t-numeric">{{ money(total()) }}</span>
          </div>
        </div>
      </div>

      @if (error()) {
        <p class="manila-error">{{ error() }}</p>
      }
      <div class="manila-page-pad manila-form-actions">
        <ion-button expand="block" [disabled]="saving() || !canSave()" (click)="save()">
          @if (saving()) { <ion-spinner name="crescent"></ion-spinner> } @else { Save invoice }
        </ion-button>
      </div>
    </ion-content>
  `,
  styles: [
    `
      /* Gap below Log expense; layout-only. */
      .invoice-builder-total {
        margin-top: var(--space-4);
      }
      .invoice-builder-dates {
        display: flex;
        flex-direction: column;
        gap: var(--space-3);
        padding-top: 0;
      }
      /* Inset sliding list: gap under section title (layout-only). */
      .invoice-builder-lines {
        margin-top: 0;
        margin-bottom: var(--space-3);
      }
    `,
  ],
})
export class InvoiceBuilderPage implements OnInit, ViewDidEnter {
  private readonly moneyService = inject(MoneyService);
  private readonly accountsService = inject(AccountsService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly alerts = inject(AlertController);
  private readonly tenant = inject(TenantService);

  readonly money = money;
  readonly invoiceWorkLineDate = invoiceWorkLineDate;
  readonly invoiceWorkLineDetail = invoiceWorkLineDetail;

  private readonly isCrew = computed(() => shellFor(this.auth.currentUser()) === 'crew');
  /** Crew always bill the business; others pick when they can reach clients. */
  readonly canChooseBillTo = computed(() => !this.isCrew() && canUseArea(this.auth.currentUser(), 'clients'));
  readonly canLogExpenses = computed(() => canUseArea(this.auth.currentUser(), 'expenses'));
  readonly backHref = computed(() => (this.isCrew() ? '/tabs/invoices' : '/tabs/money'));
  readonly businessName = computed(
    () => this.tenant.tenants().find((t) => t.slug === this.tenant.currentSlug())?.name || 'the business',
  );

  readonly billTo = signal<InvoiceBillTo>('TENANT');
  readonly clientId = signal('');
  readonly clients = signal<Pick<Account, 'id' | 'name'>[]>([]);
  readonly clientOptions = computed<PickOption[]>(() => this.clients().map((c) => ({ id: c.id, label: c.name })));
  readonly range = signal<'all' | 'custom'>('all');
  readonly from = signal(localToday().slice(0, 8) + '01');
  readonly to = signal(localToday());

  readonly preview = signal<InvoicePreview | null>(null);
  readonly loading = signal(false);
  readonly loadError = signal<string | null>(null);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  /** Lines removed from this invoice only (keyed by time entry or expense ids). */
  private readonly excluded = signal<Set<string>>(new Set());

  readonly workLines = computed(() => (this.preview()?.projects ?? []).reduce<InvoicePreviewLine[]>((all, p) => all.concat(p.lines), []));

  readonly visibleWorkLines = computed(() => this.workLines().filter((l) => !this.excluded().has(this.lineKey(l))));

  readonly visibleExpenses = computed(() => (this.preview()?.expenses ?? []).filter((l) => !this.excluded().has(this.lineKey(l))));

  readonly total = computed(() => {
    const p = this.preview();
    const picked = [...this.workLines(), ...(p?.expenses ?? [])].filter((l) => !this.excluded().has(this.lineKey(l)));
    return Math.round(picked.reduce((s, l) => s + l.amount, 0) * 100) / 100;
  });

  readonly canSave = computed(() => {
    if (this.billTo() === 'CLIENT' && !this.clientId()) return false;
    return [...this.workLines(), ...(this.preview()?.expenses ?? [])].some((l) => !this.excluded().has(this.lineKey(l)));
  });

  ngOnInit(): void {
    const asked = this.route.snapshot.queryParamMap.get('billTo');
    this.billTo.set(this.isCrew() || asked === 'TENANT' || !this.canChooseBillTo() ? 'TENANT' : 'CLIENT');
    const clientId = this.route.snapshot.queryParamMap.get('clientId');
    if (clientId) this.clientId.set(clientId);
    if (this.canChooseBillTo()) {
      void this.tenant.load();
      firstValueFrom(this.accountsService.lookup())
        .then((list) => this.clients.set(list))
        .catch(() => undefined);
    }
  }

  /** Also reloads after logging an expense and coming back. */
  ionViewDidEnter(): void {
    void this.load();
  }

  setBillTo(value: InvoiceBillTo): void {
    this.billTo.set(value);
    void this.load();
  }

  setClient(id: string): void {
    this.clientId.set(id);
    void this.load();
  }

  setRange(value: 'all' | 'custom'): void {
    this.range.set(value);
    void this.load();
  }

  setFrom(value: string): void {
    if (!value) return;
    this.from.set(value);
    void this.load();
  }

  setTo(value: string): void {
    if (!value) return;
    this.to.set(value);
    void this.load();
  }

  lineKey(l: InvoicePreviewLine): string {
    return [...l.timeEntryIds, ...(l.expenseIds ?? [])].join(',') || l.description;
  }

  async askRemoveLine(l: InvoicePreviewLine, event: Event): Promise<void> {
    event.stopPropagation();
    const sliding = slidingFromEvent(event);
    const alert = await this.alerts.create({
      header: 'Remove from this invoice?',
      message: 'This does not delete the work or expense. It stays unbilled and you can add it to another invoice later.',
      buttons: [
        { text: 'Keep', role: 'cancel' },
        { text: 'Remove', role: 'destructive' },
      ],
    });
    await alert.present();
    const { role } = await alert.onDidDismiss();
    if (role === 'cancel' || role === 'backdrop') {
      await sliding?.close().catch(() => undefined);
      return;
    }
    await fadeOutSlidingRow(sliding);
    const next = new Set(this.excluded());
    next.add(this.lineKey(l));
    this.excluded.set(next);
  }

  logExpense(): void {
    void this.router.navigate(['/tabs/expenses/new'], { queryParams: { returnTo: this.router.url } });
  }

  async load(): Promise<void> {
    if (this.billTo() === 'CLIENT' && !this.clientId()) {
      this.preview.set(null);
      return;
    }
    const from = this.range() === 'all' ? ALL_UNBILLED_FROM : this.from();
    const to = this.range() === 'all' ? localToday() : this.to();
    if (!from || !to || from > to) return;
    this.loading.set(true);
    this.loadError.set(null);
    try {
      this.preview.set(await firstValueFrom(this.moneyService.invoicePreview(this.billTo(), from, to, this.billTo() === 'CLIENT' ? this.clientId() : undefined)));
      this.excluded.set(new Set());
    } catch (err) {
      this.loadError.set(apiErrorMessage(err, 'the unbilled work'));
    } finally {
      this.loading.set(false);
    }
  }

  async save(): Promise<void> {
    const p = this.preview();
    const lines: InvoiceLinePayload[] = [];
    for (const l of [...this.workLines(), ...(p?.expenses ?? [])]) {
      if (this.excluded().has(this.lineKey(l))) continue;
      lines.push({
        projectId: l.projectId ?? undefined,
        description: l.description,
        quantity: l.quantity,
        unitPrice: l.unitPrice,
        timeEntryIds: l.timeEntryIds.length ? l.timeEntryIds : undefined,
        expenseIds: l.expenseIds?.length ? l.expenseIds : undefined,
      });
    }
    if (!lines.length) return this.error.set('Pick work or expenses to include on the invoice.');
    lines.forEach((l, i) => (l.sortOrder = i));
    this.error.set(null);
    this.saving.set(true);
    try {
      const invoice = await firstValueFrom(
        this.moneyService.createInvoice({
          billTo: this.billTo(),
          clientId: this.billTo() === 'CLIENT' ? this.clientId() : undefined,
          issueDate: new Date(`${localToday()}T12:00:00`).toISOString(),
          lineItems: lines,
        }),
      );
      void this.router.navigateByUrl(`/tabs/invoices/${invoice.id}`, { replaceUrl: true });
    } catch (err) {
      this.error.set((err as { error?: { message?: string } })?.error?.message ?? 'That did not save. Try again.');
    } finally {
      this.saving.set(false);
    }
  }
}

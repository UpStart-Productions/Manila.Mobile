import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { IonButton, IonContent, IonInput, IonLabel, IonSegment, IonSegmentButton, IonSpinner, IonToggle, ViewDidEnter } from '@ionic/angular/standalone';
import { LucideAngularModule } from 'lucide-angular';
import { DetailHeaderComponent } from '../../shared/detail-header.component';
import { PickerFieldComponent } from '../../shared/sheets/picker-field.component';
import { PickOption } from '../../shared/sheets/picker-sheet.component';
import { CurrencyInputComponent } from '../../shared/fields/currency-input.component';
import { AuthService } from '../../core/auth.service';
import { AccountsService } from '../../core/accounts.service';
import { MoneyService } from '../../core/money.service';
import { Account, InvoiceBillTo, InvoiceLinePayload, InvoicePreview, InvoicePreviewLine, canUseArea, money } from '../../core/models';
import { shellFor } from '../../core/shell';
import { apiErrorMessage } from '../../shared/initials';
import { ALL_UNBILLED_FROM, localToday } from './invoice.util';

type ExtraLine = { id: number; description: string; amount: number | null };

/**
 * The one invoice builder in the app, for everyone:
 *  - TENANT: a person bills the business for their own work (crew, contractors). Their unbilled time and reimbursable
 *    expenses, plus any line they add. Flat-fee visits come in as 1 × the flat pay.
 *  - CLIENT: the business bills a client from the team's billable time and the client's billable expenses.
 * Pick the work (everything through today, or a date range), untick what shouldn't go on it, add lines, save.
 * Sending happens on the invoice's own screen, with one confirmation.
 */
@Component({
  selector: 'app-invoice-builder',
  imports: [FormsModule, LucideAngularModule, DetailHeaderComponent, PickerFieldComponent, CurrencyInputComponent, IonContent, IonSegment, IonSegmentButton, IonLabel, IonInput, IonToggle, IonButton, IonSpinner],
  template: `
    <app-detail-header [backHref]="backHref()" title="New invoice"></app-detail-header>
    <ion-content class="manila-list-content">
      <div class="manila-card manila-card--pad manila-form">
        @if (canChooseBillTo()) {
          <div class="manila-field">
            <span class="manila-field__label">Bill to</span>
            <div class="manila-segment">
              <ion-segment [value]="billTo()" (ionChange)="setBillTo($any($event).detail.value)">
                <ion-segment-button value="CLIENT"><ion-label>A client</ion-label></ion-segment-button>
                <ion-segment-button value="TENANT"><ion-label>The business</ion-label></ion-segment-button>
              </ion-segment>
            </div>
          </div>
        }
        @if (billTo() === 'CLIENT') {
          <app-picker-field label="Client" title="Bill which client?" [options]="clientOptions()" [value]="clientId()" (valueChange)="setClient($event)"></app-picker-field>
        }
        <div class="manila-field">
          <span class="manila-field__label">Work to include</span>
          <div class="manila-segment">
            <ion-segment [value]="range()" (ionChange)="setRange($any($event).detail.value)">
              <ion-segment-button value="all"><ion-label>Through today</ion-label></ion-segment-button>
              <ion-segment-button value="custom"><ion-label>Date range</ion-label></ion-segment-button>
            </ion-segment>
          </div>
        </div>
        @if (range() === 'custom') {
          <label class="manila-field">
            <span class="manila-field__label">From</span>
            <ion-input type="date" [value]="from()" (ionChange)="from.set($any($event).detail.value); load()"></ion-input>
          </label>
          <label class="manila-field">
            <span class="manila-field__label">To</span>
            <ion-input type="date" [value]="to()" (ionChange)="to.set($any($event).detail.value); load()"></ion-input>
          </label>
        }
      </div>

      @if (loading()) {
        <div class="manila-state"><ion-spinner name="crescent"></ion-spinner></div>
      } @else if (loadError()) {
        <div class="manila-state"><p>{{ loadError() }}</p></div>
      } @else if (preview(); as p) {
        @if (p.missingRates.length) {
          <p class="manila-error">{{ p.missingRates.length }} time {{ p.missingRates.length === 1 ? 'entry has' : 'entries have' }} no rate, so {{ p.missingRates.length === 1 ? 'it is' : 'they are' }} left off. {{ billTo() === 'TENANT' ? 'Ask the business to set your rate.' : 'Set a rate in Manila on the web.' }}</p>
        }
        @if (workLines().length) {
          <div class="manila-section-head">Work <span class="count-badge">{{ workLines().length }}</span></div>
          <div class="manila-card">
            @for (l of workLines(); track lineKey(l)) {
              <label class="manila-row">
                <span class="manila-row__text">
                  <span class="manila-row__title t-pre">{{ firstLine(l.description) }}</span>
                  <span class="manila-row__sub">{{ l.quantity }} × {{ money(l.unitPrice) }} · {{ money(l.amount) }}</span>
                </span>
                <ion-toggle [checked]="included(l)" (ionChange)="include(l, $any($event).detail.checked)" [attr.aria-label]="'Include ' + firstLine(l.description)"></ion-toggle>
              </label>
            }
          </div>
        }
        @if (p.expenses.length) {
          <div class="manila-section-head">Expenses <span class="count-badge">{{ p.expenses.length }}</span></div>
          <div class="manila-card">
            @for (l of p.expenses; track lineKey(l)) {
              <label class="manila-row">
                <span class="manila-row__text">
                  <span class="manila-row__title">{{ firstLine(l.description) }}</span>
                  <span class="manila-row__sub">{{ money(l.amount) }}</span>
                </span>
                <ion-toggle [checked]="included(l)" (ionChange)="include(l, $any($event).detail.checked)" [attr.aria-label]="'Include ' + firstLine(l.description)"></ion-toggle>
              </label>
            }
          </div>
        }
        @if (!workLines().length && !p.expenses.length) {
          <p class="manila-note">No unbilled work or expenses {{ range() === 'all' ? 'yet' : 'in these dates' }}. You can still add lines below.</p>
        }
      }

      @if (canLogExpenses()) {
        <div class="manila-page-pad">
          <button type="button" class="manila-btn manila-btn--soft manila-btn--block" (click)="logExpense()">
            <i-lucide name="receipt" [size]="18"></i-lucide>Log an expense
          </button>
        </div>
      }

      <div class="manila-section-head">Other lines</div>
      @for (x of extras(); track x.id) {
        <div class="manila-card manila-card--pad manila-form">
          <label class="manila-field">
            <span class="manila-field__label">What for</span>
            <ion-input placeholder="Coffee pods" autocapitalize="sentences" [(ngModel)]="x.description" (ionInput)="touch()"></ion-input>
          </label>
          <label class="manila-field">
            <span class="manila-field__label">Amount</span>
            <app-currency-input [(ngModel)]="x.amount" (ngModelChange)="touch()"></app-currency-input>
          </label>
          <button type="button" class="manila-btn manila-btn--text" (click)="removeExtra(x.id)">Remove line</button>
        </div>
      }
      <div class="manila-page-pad">
        <button type="button" class="manila-btn manila-btn--soft manila-btn--block" (click)="addExtra()">
          <i-lucide name="plus" [size]="18"></i-lucide>Add a line
        </button>
      </div>

      <div class="manila-card">
        <div class="manila-row manila-row--total">
          <span class="manila-row__text manila-row__title">Total</span>
          <span class="manila-row__value">{{ money(total()) }}</span>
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
})
export class InvoiceBuilderPage implements OnInit, ViewDidEnter {
  private readonly moneyService = inject(MoneyService);
  private readonly accountsService = inject(AccountsService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  readonly money = money;

  private readonly isCrew = computed(() => shellFor(this.auth.currentUser()) === 'crew');
  /** Crew always bill the business; others pick when they can reach clients. */
  readonly canChooseBillTo = computed(() => !this.isCrew() && canUseArea(this.auth.currentUser(), 'clients'));
  readonly canLogExpenses = computed(() => canUseArea(this.auth.currentUser(), 'expenses'));
  readonly backHref = computed(() => (this.isCrew() ? '/tabs/invoices' : '/tabs/money'));

  readonly billTo = signal<InvoiceBillTo>('TENANT');
  readonly clientId = signal('');
  readonly clients = signal<Account[]>([]);
  readonly clientOptions = computed<PickOption[]>(() => this.clients().map((c) => ({ id: c.id, label: c.name })));
  readonly range = signal<'all' | 'custom'>('all');
  readonly from = signal(localToday().slice(0, 8) + '01');
  readonly to = signal(localToday());

  readonly preview = signal<InvoicePreview | null>(null);
  readonly loading = signal(false);
  readonly loadError = signal<string | null>(null);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly extras = signal<ExtraLine[]>([]);
  /** Lines the person unticked (keyed by their time entry or expense ids). */
  private readonly excluded = signal<Set<string>>(new Set());
  private readonly version = signal(0);
  private nextExtraId = 1;

  readonly workLines = computed(() => (this.preview()?.projects ?? []).reduce<InvoicePreviewLine[]>((all, p) => all.concat(p.lines), []));

  readonly total = computed(() => {
    this.version();
    const p = this.preview();
    const picked = [...this.workLines(), ...(p?.expenses ?? [])].filter((l) => !this.excluded().has(this.lineKey(l)));
    const sum = picked.reduce((s, l) => s + l.amount, 0) + this.extras().reduce((s, x) => s + (x.amount ?? 0), 0);
    return Math.round(sum * 100) / 100;
  });

  readonly canSave = computed(() => {
    this.version();
    if (this.billTo() === 'CLIENT' && !this.clientId()) return false;
    const picked = [...this.workLines(), ...(this.preview()?.expenses ?? [])].some((l) => !this.excluded().has(this.lineKey(l)));
    return picked || this.extras().some((x) => x.description.trim() && (x.amount ?? 0) > 0);
  });

  ngOnInit(): void {
    const asked = this.route.snapshot.queryParamMap.get('billTo');
    this.billTo.set(this.isCrew() || asked === 'TENANT' || !this.canChooseBillTo() ? 'TENANT' : 'CLIENT');
    const clientId = this.route.snapshot.queryParamMap.get('clientId');
    if (clientId) this.clientId.set(clientId);
    if (this.canChooseBillTo()) {
      firstValueFrom(this.accountsService.list())
        .then((list) => this.clients.set(list.filter((a) => a.isActive)))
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

  lineKey(l: InvoicePreviewLine): string {
    return [...l.timeEntryIds, ...(l.expenseIds ?? [])].join(',') || l.description;
  }

  firstLine(text: string): string {
    return text.split('\n')[0];
  }

  included(l: InvoicePreviewLine): boolean {
    return !this.excluded().has(this.lineKey(l));
  }

  include(l: InvoicePreviewLine, on: boolean): void {
    const next = new Set(this.excluded());
    if (on) next.delete(this.lineKey(l));
    else next.add(this.lineKey(l));
    this.excluded.set(next);
  }

  addExtra(): void {
    this.extras.update((list) => [...list, { id: this.nextExtraId++, description: '', amount: null }]);
  }

  removeExtra(id: number): void {
    this.extras.update((list) => list.filter((x) => x.id !== id));
  }

  /** ngModel edits inside extras don't change the signal itself; bump so totals recompute. */
  touch(): void {
    this.version.update((n) => n + 1);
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
    for (const x of this.extras()) {
      if (!x.description.trim() && !x.amount) continue;
      if (!x.description.trim() || !x.amount || x.amount <= 0) return this.error.set('Give each added line what it’s for and an amount.');
      lines.push({ description: x.description.trim(), quantity: 1, unitPrice: x.amount });
    }
    if (!lines.length) return this.error.set('Pick something to invoice, or add a line.');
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

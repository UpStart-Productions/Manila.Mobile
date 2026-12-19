import { Component, OnInit, inject, signal, computed } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { AlertController, IonContent, IonInput, IonToggle, IonSpinner, IonButton, ToastController } from '@ionic/angular/standalone';
import { leaveDeleted, leaveDrillIn, safeInAppReturn } from '../../core/nav';
import { AuthService } from '../../core/auth.service';
import { shellFor } from '../../core/shell';
import { LucideAngularModule } from 'lucide-angular';
import { DetailHeaderComponent } from '../../shared/detail-header.component';
import { MoneyService } from '../../core/money.service';
import { ProjectsService } from '../../core/projects.service';
import { CapturedReceipt, ReceiptCameraService, ReceiptCaptureError } from '../../core/receipt-camera.service';
import { Expense, ExpenseCategory, Project, money, toNumber } from '../../core/models';
import { resolveAssetUrl } from '../../core/asset-url.util';
import { apiErrorMessage } from '../../shared/initials';
import { DateFieldComponent } from '../../shared/sheets/date-field.component';
import { PickerFieldComponent } from '../../shared/sheets/picker-field.component';
import { PickOption } from '../../shared/sheets/picker-sheet.component';
import { CurrencyInputComponent } from '../../shared/fields/currency-input.component';
import { businessTodayKey, dateOnlyFromKey, dateOnlyKey } from '../../core/dates';

/** New or edit expense; optional product or receipt photo via Capacitor Camera (?camera=1 opens the picker on load). */
@Component({
  selector: 'app-expense-form',
  imports: [
    FormsModule,
    LucideAngularModule,
    DetailHeaderComponent,
    IonContent,
    IonInput,
    IonToggle,
    IonSpinner,
    IonButton,
    PickerFieldComponent,
    DateFieldComponent,
    CurrencyInputComponent,
  ],
  template: `
    <app-detail-header [backHref]="backHref" [title]="isEdit ? 'Edit expense' : 'New expense'"></app-detail-header>
    <ion-content class="manila-list-content">

      <button type="button" class="manila-card receipt" (click)="capture()">
        @if (receipt(); as r) {
          <img [src]="r.previewUrl" alt="Expense photo" />
          <span class="manila-chip retake"><i-lucide name="camera" [size]="16"></i-lucide>Change photo</span>
        } @else if (existingReceiptUrl()) {
          <img [src]="existingReceiptUrl()!" alt="Expense photo" />
          <span class="manila-chip retake"><i-lucide name="camera" [size]="16"></i-lucide>Change photo</span>
        } @else {
          <i-lucide name="camera" [size]="26"></i-lucide>
          <span class="t-body-strong">Add product or receipt photo</span>
        }
      </button>

      <div class="manila-card manila-form">
        <label class="manila-field">
          <span class="manila-field__label">Amount</span>
          @if (lockedOnInvoice) {
            <span class="t-title t-numeric">{{ amount != null ? money(amount) : '' }}</span>
          } @else {
            <app-currency-input [(ngModel)]="amount" name="amount" inputClass="manila-title-input"></app-currency-input>
          }
        </label>
        <label class="manila-field">
          <span class="manila-field__label">What was it for?</span>
          <ion-input placeholder="Lunch with Harbor Coffee" [(ngModel)]="description" autocapitalize="sentences"></ion-input>
        </label>
        <app-date-field label="Date" [value]="incurredOn" (valueChange)="incurredOn = $event"></app-date-field>
        <app-picker-field label="Category" [options]="categoryOptions()" [value]="category" (valueChange)="category = $event"></app-picker-field>
        <!-- Crew only bill their own invoice to the business: always reimbursed, no projects or clients. -->
        @if (!isCrew) {
          @if (lockedOnInvoice) {
            <div class="manila-field">
              <span class="manila-field__label">Project</span>
              <span class="t-body">{{ projectLabel() }}</span>
            </div>
          } @else {
            <app-picker-field label="Project" title="Project (optional)" placeholder="None" noneLabel="No project" [options]="projectOptions()" [value]="projectId" (valueChange)="projectId = $event"></app-picker-field>
          }
          <div class="manila-field manila-field--row"><span class="manila-field__label">Reimburse me</span><ion-toggle [(ngModel)]="isReimbursable" [disabled]="lockedOnInvoice"></ion-toggle></div>
          <div class="manila-field manila-field--row"><span class="manila-field__label">Bill to the client</span><ion-toggle [(ngModel)]="isBillable" [disabled]="lockedOnInvoice"></ion-toggle></div>
        }
      </div>

      @if (lockedOnInvoice) {
        <p class="manila-note manila-page-pad">Amount, project, and billing flags stay as they were on the invoice. You can still change the description, category, and date.</p>
      }

      @if (loading()) {
        <div class="manila-state"><ion-spinner name="crescent"></ion-spinner></div>
      }

      @if (error()) {
        <p class="manila-error">{{ error() }}</p>
      }
      @if (isEdit && !lockedOnInvoice) {
        <div class="manila-page-pad">
          <ion-button fill="clear" color="danger" expand="block" [disabled]="saving()" (click)="confirmDelete()">Delete expense</ion-button>
        </div>
      }
      <div class="manila-page-pad manila-form-actions">
        <ion-button expand="block" [disabled]="saving() || loading()" (click)="save()">
          @if (saving()) { <ion-spinner name="crescent"></ion-spinner> } @else { {{ isEdit ? 'Save changes' : 'Save expense' }} }
        </ion-button>
      </div>
    </ion-content>
  `,
  styles: [
    `
      /* Tap-to-photograph receipt area; shows the photo once taken. */
      .receipt {
        position: relative;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: var(--space-2);
        width: calc(100% - 2 * var(--space-4));
        min-height: 8rem;
        border-style: dashed;
        background: var(--manila-ocean-50);
        color: var(--manila-ocean-dark);
      }
      .receipt img {
        width: 100%;
        max-height: 16rem;
        object-fit: cover;
      }
      .retake {
        position: absolute;
        right: var(--space-3);
        bottom: var(--space-3);
      }
    `,
  ],
})
export class ExpenseFormPage implements OnInit {
  private readonly moneyService = inject(MoneyService);
  private readonly projectsService = inject(ProjectsService);
  private readonly camera = inject(ReceiptCameraService);
  private readonly toasts = inject(ToastController);
  private readonly alerts = inject(AlertController);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly auth = inject(AuthService);

  readonly money = money;
  private readonly editId = this.route.snapshot.paramMap.get('id');
  readonly isEdit = !!this.editId;

  /** Crew log supplies they bought, to bill on their own invoice to the business. */
  readonly isCrew = shellFor(this.auth.currentUser()) === 'crew';
  /** Where to go back to (the invoice builder or Invoices send their own address). */
  readonly returnTo =
    safeInAppReturn(this.route.snapshot.queryParamMap.get('returnTo')) ?? (this.isCrew ? '/tabs/invoices' : '/tabs/money');
  readonly backHref = this.isEdit ? `/tabs/expenses/${this.editId}` : this.returnTo;
  /** Set when opened from the invoice builder so flags match client vs business invoices. */
  private readonly invoiceBillTo = this.route.snapshot.queryParamMap.get('billTo');
  private readonly invoiceClientId = this.route.snapshot.queryParamMap.get('clientId');

  amount: number | null = null;
  description = '';
  incurredOn = businessTodayKey();
  category = '';
  projectId = '';
  isReimbursable = this.isCrew || this.invoiceBillTo === 'TENANT';
  isBillable = this.invoiceBillTo === 'CLIENT';

  readonly receipt = signal<CapturedReceipt | null>(null);
  readonly existingReceiptUrl = signal<string | null>(null);
  readonly loading = signal(!!this.editId);
  lockedOnInvoice = false;
  readonly categories = signal<ExpenseCategory[]>([]);
  readonly projects = signal<Project[]>([]);
  readonly categoryOptions = computed<PickOption[]>(() =>
    this.categories().map((c) => ({ id: c.name, label: c.name, icon: c.icon })),
  );
  readonly projectOptions = computed<PickOption[]>(() => {
    const list = this.invoiceClientId
      ? this.projects().filter((p) => p.clientId === this.invoiceClientId || p.client?.id === this.invoiceClientId)
      : this.projects();
    return list.map((p) => ({ id: p.id, label: p.name, sub: p.client?.name, color: p.color ?? null }));
  });
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);

  projectLabel(): string {
    if (!this.projectId) return 'None';
    return this.projects().find((p) => p.id === this.projectId)?.name ?? 'None';
  }

  ngOnInit(): void {
    void this.init();
  }

  private async init(): Promise<void> {
    firstValueFrom(this.moneyService.categories()).then((c) => this.categories.set(c)).catch(() => undefined);
    if (!this.isCrew) {
      await firstValueFrom(this.projectsService.list())
        .then((p) => this.projects.set(p.filter((x) => x.isActive)))
        .catch(() => undefined);
    }
    if (this.editId) {
      try {
        const e = await firstValueFrom(this.moneyService.expense(this.editId));
        this.applyExpense(e);
      } catch (err) {
        this.error.set(apiErrorMessage(err, 'this expense'));
      } finally {
        this.loading.set(false);
      }
    }
    if (this.route.snapshot.queryParamMap.get('camera') && !this.isEdit) {
      void this.router.navigate([], { queryParams: { returnTo: this.route.snapshot.queryParamMap.get('returnTo') }, replaceUrl: true });
      void this.capture();
    }
  }

  private applyExpense(e: Expense): void {
    this.amount = toNumber(e.amount);
    this.description = e.description;
    this.incurredOn = dateOnlyKey(e.incurredAt) ?? this.incurredOn;
    this.category = e.category ?? '';
    this.projectId = e.projectId ?? '';
    this.isReimbursable = e.isReimbursable;
    this.isBillable = e.isBillable;
    this.existingReceiptUrl.set(resolveAssetUrl(e.receiptUrl, 'md'));
    this.lockedOnInvoice = !!(e.billingInvoice || e.reimbursementInvoice);
  }

  async capture(): Promise<void> {
    try {
      const shot = await this.camera.capture('prompt');
      if (shot) this.receipt.set(shot);
    } catch (err) {
      const message =
        err instanceof ReceiptCaptureError ? err.message : 'The photo did not load. Try again.';
      await this.toast(message);
    }
  }

  async save(): Promise<void> {
    const amount = this.amount;
    if (amount == null || amount <= 0) return this.error.set('Enter the amount.');
    if (!this.description.trim()) return this.error.set('Say what it was for.');
    if (this.invoiceBillTo === 'CLIENT' && this.invoiceClientId && !this.projectId) {
      return this.error.set('Pick the project for this client so the expense can go on the invoice.');
    }
    this.error.set(null);
    this.saving.set(true);
    const payload = {
      amount,
      description: this.description.trim(),
      incurredAt: dateOnlyFromKey(this.incurredOn).toISOString(),
      category: this.category || undefined,
      projectId: this.isCrew ? undefined : this.projectId || undefined,
      isReimbursable: this.isCrew ? true : this.isReimbursable,
      isBillable: this.isCrew ? false : this.isBillable,
    };
    try {
      const expense = this.isEdit
        ? await firstValueFrom(this.moneyService.updateExpense(this.editId!, payload))
        : await firstValueFrom(this.moneyService.createExpense(payload));
      const r = this.receipt();
      if (r) {
        await firstValueFrom(this.moneyService.uploadReceipt(expense.id, r.blob, r.fileName)).catch(async () => {
          await this.toast('Saved, but the receipt photo did not upload.');
        });
      }
      await this.toast(this.isEdit ? 'Expense updated.' : 'Expense saved.');
      void leaveDrillIn(this.router, this.isEdit ? this.backHref : this.returnTo);
    } catch (err) {
      this.error.set((err as { error?: { message?: string } })?.error?.message ?? 'That did not save. Try again.');
    } finally {
      this.saving.set(false);
    }
  }

  async confirmDelete(): Promise<void> {
    if (!this.editId) return;
    const alert = await this.alerts.create({
      header: 'Delete this expense?',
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
    if (!this.editId) return;
    this.saving.set(true);
    try {
      await firstValueFrom(this.moneyService.deleteExpense(this.editId));
      await this.toast('Expense deleted.');
      void leaveDeleted(this.router, `/tabs/expenses/${this.editId}`, this.returnTo);
    } catch (err) {
      this.error.set((err as { error?: { message?: string } })?.error?.message ?? 'That expense could not be deleted.');
    } finally {
      this.saving.set(false);
    }
  }

  private async toast(message: string): Promise<void> {
    const t = await this.toasts.create({ message, duration: 2400, position: 'top' });
    await t.present();
  }
}

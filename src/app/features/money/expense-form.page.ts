import { Component, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { IonContent, IonInput, IonSelect, IonSelectOption, IonToggle, IonSpinner, NavController, ToastController } from '@ionic/angular/standalone';
import { LucideAngularModule } from 'lucide-angular';
import { DetailHeaderComponent } from '../../shared/detail-header.component';
import { MoneyService } from '../../core/money.service';
import { ProjectsService } from '../../core/projects.service';
import { CapturedReceipt, ReceiptCameraService } from '../../core/receipt-camera.service';
import { ExpenseCategory, Project } from '../../core/models';

/** New expense, usually started from "Snap a receipt" (?camera=1 opens the camera first). */
@Component({
  selector: 'app-expense-form',
  imports: [FormsModule, LucideAngularModule, DetailHeaderComponent, IonContent, IonInput, IonSelect, IonSelectOption, IonToggle, IonSpinner],
  template: `
    <app-detail-header backHref="/tabs/money" title="New expense" primaryLabel="Save" primaryIcon="check" [primaryBusy]="saving()" (primary)="save()"></app-detail-header>
    <ion-content class="manila-list-content">

      <button type="button" class="receipt" (click)="capture()">
        @if (receipt(); as r) {
          <img [src]="r.previewUrl" alt="Receipt photo" />
          <span class="retake"><i-lucide name="camera" [size]="16"></i-lucide>Retake</span>
        } @else {
          <i-lucide name="camera" [size]="26"></i-lucide>
          <span>Add a receipt photo</span>
        }
      </button>

      <div class="manila-card form">
        <label class="field">
          <span>Amount</span>
          <ion-input type="number" inputmode="decimal" placeholder="0.00" [(ngModel)]="amount" class="amount"></ion-input>
        </label>
        <label class="field">
          <span>What was it for?</span>
          <ion-input placeholder="Lunch with Harbor Coffee" [(ngModel)]="description" autocapitalize="sentences"></ion-input>
        </label>
        <label class="field">
          <span>Date</span>
          <ion-input type="date" [(ngModel)]="incurredOn"></ion-input>
        </label>
        <div class="field">
          <span>Category</span>
          <ion-select interface="action-sheet" placeholder="Choose" [(ngModel)]="category">
            @for (c of categories(); track c.id) {
              <ion-select-option [value]="c.name">{{ c.name }}</ion-select-option>
            }
          </ion-select>
        </div>
        <div class="field">
          <span>Project (optional)</span>
          <ion-select interface="action-sheet" placeholder="None" [(ngModel)]="projectId">
            <ion-select-option value="">None</ion-select-option>
            @for (p of projects(); track p.id) {
              <ion-select-option [value]="p.id">{{ p.name }}{{ p.client ? ' · ' + p.client.name : '' }}</ion-select-option>
            }
          </ion-select>
        </div>
        <div class="field row"><span>Reimburse me</span><ion-toggle [(ngModel)]="isReimbursable"></ion-toggle></div>
        <div class="field row"><span>Bill to the client</span><ion-toggle [(ngModel)]="isBillable"></ion-toggle></div>
      </div>

      @if (error()) {
        <p class="error">{{ error() }}</p>
      }
      <button type="button" class="save" [disabled]="saving()" (click)="save()">
        @if (saving()) { <ion-spinner name="crescent"></ion-spinner> } @else { Save expense }
      </button>
    </ion-content>
  `,
  styles: [
    `
      .receipt {
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 0.5rem;
        position: relative;
        width: calc(100% - 2rem);
        min-height: 8rem;
        margin: 0 1rem 0.75rem;
        border: 1.5px dashed #b8cddd;
        border-radius: 1rem;
        background: var(--manila-ocean-50);
        color: var(--manila-ocean-dark);
        font: inherit;
        font-weight: 600;
        overflow: hidden;
      }
      .receipt img {
        width: 100%;
        max-height: 16rem;
        object-fit: cover;
      }
      .retake {
        position: absolute;
        right: 0.75rem;
        bottom: 0.75rem;
        display: inline-flex;
        align-items: center;
        gap: 0.25rem;
        padding: 0.375rem 0.75rem;
        border-radius: 999px;
        background: rgba(12, 36, 56, 0.75);
        color: #ffffff;
        font-size: 0.8125rem;
      }
      .form {
        padding: 0.25rem 1rem;
      }
      .field {
        display: block;
        padding: 0.625rem 0;
        border-bottom: 1px solid var(--manila-border);
      }
      .field:last-child {
        border-bottom: 0;
      }
      .field > span {
        display: block;
        font-size: 0.8125rem;
        font-weight: 600;
        color: var(--manila-text-muted);
      }
      .field.row {
        display: flex;
        align-items: center;
        justify-content: space-between;
      }
      .field.row > span {
        font-size: 1rem;
        font-weight: 500;
        color: var(--manila-navy-text);
      }
      .amount {
        font-size: 1.5rem;
        font-weight: 700;
      }
      .error {
        margin: 0.5rem 1.25rem;
        color: var(--manila-coral-dark);
      }
      .save {
        display: block;
        width: calc(100% - 2rem);
        margin: 1rem;
        min-height: 3rem;
        border: 0;
        border-radius: 0.875rem;
        background: var(--manila-ocean);
        color: #ffffff;
        font: inherit;
        font-weight: 600;
      }
      .save:disabled {
        opacity: 0.6;
      }
    `,
  ],
})
export class ExpenseFormPage implements OnInit {
  private readonly moneyService = inject(MoneyService);
  private readonly projectsService = inject(ProjectsService);
  private readonly camera = inject(ReceiptCameraService);
  private readonly nav = inject(NavController);
  private readonly toasts = inject(ToastController);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  amount: number | null = null;
  description = '';
  incurredOn = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  category = '';
  projectId = '';
  isReimbursable = false;
  isBillable = false;

  readonly receipt = signal<CapturedReceipt | null>(null);
  readonly categories = signal<ExpenseCategory[]>([]);
  readonly projects = signal<Project[]>([]);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);

  ngOnInit(): void {
    firstValueFrom(this.moneyService.categories()).then((c) => this.categories.set(c)).catch(() => undefined);
    firstValueFrom(this.projectsService.list())
      .then((p) => this.projects.set(p.filter((x) => x.isActive)))
      .catch(() => undefined);
    if (this.route.snapshot.queryParamMap.get('camera')) {
      void this.router.navigate([], { queryParams: {}, replaceUrl: true });
      void this.capture();
    }
  }

  async capture(): Promise<void> {
    const shot = await this.camera.capture(this.receipt() ? 'prompt' : 'camera');
    if (shot) this.receipt.set(shot);
  }

  async save(): Promise<void> {
    const amount = Number(this.amount);
    if (!amount || amount <= 0) return this.error.set('Enter the amount.');
    if (!this.description.trim()) return this.error.set('Say what it was for.');
    this.error.set(null);
    this.saving.set(true);
    try {
      const expense = await firstValueFrom(
        this.moneyService.createExpense({
          amount,
          description: this.description.trim(),
          incurredAt: new Date(`${this.incurredOn}T12:00:00`).toISOString(),
          category: this.category || undefined,
          projectId: this.projectId || undefined,
          isReimbursable: this.isReimbursable,
          isBillable: this.isBillable,
        }),
      );
      const r = this.receipt();
      if (r) {
        await firstValueFrom(this.moneyService.uploadReceipt(expense.id, r.blob, r.fileName)).catch(async () => {
          await this.toast('Saved, but the receipt photo did not upload. Add it on the web.');
        });
      }
      await this.toast('Expense saved.');
      this.nav.navigateBack('/tabs/money');
    } catch (err) {
      this.error.set((err as { error?: { message?: string } })?.error?.message ?? 'That did not save. Try again.');
    } finally {
      this.saving.set(false);
    }
  }

  private async toast(message: string): Promise<void> {
    const t = await this.toasts.create({ message, duration: 2400, position: 'top' });
    await t.present();
  }
}

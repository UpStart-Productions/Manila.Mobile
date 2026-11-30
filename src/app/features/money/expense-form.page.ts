import { Component, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { IonContent, IonInput, IonSelect, IonSelectOption, IonToggle, IonSpinner, IonButton, NavController, ToastController } from '@ionic/angular/standalone';
import { LucideAngularModule } from 'lucide-angular';
import { DetailHeaderComponent } from '../../shared/detail-header.component';
import { MoneyService } from '../../core/money.service';
import { ProjectsService } from '../../core/projects.service';
import { CapturedReceipt, ReceiptCameraService } from '../../core/receipt-camera.service';
import { ExpenseCategory, Project } from '../../core/models';

/** New expense, usually started from "Snap a receipt" (?camera=1 opens the camera first). */
@Component({
  selector: 'app-expense-form',
  imports: [FormsModule, LucideAngularModule, DetailHeaderComponent, IonContent, IonInput, IonSelect, IonSelectOption, IonToggle, IonSpinner, IonButton],
  template: `
    <app-detail-header backHref="/tabs/money" title="New expense" primaryLabel="Save" primaryIcon="check" [primaryBusy]="saving()" (primary)="save()"></app-detail-header>
    <ion-content class="manila-list-content">

      <button type="button" class="manila-card receipt" (click)="capture()">
        @if (receipt(); as r) {
          <img [src]="r.previewUrl" alt="Receipt photo" />
          <span class="manila-chip retake"><i-lucide name="camera" [size]="16"></i-lucide>Retake</span>
        } @else {
          <i-lucide name="camera" [size]="26"></i-lucide>
          <span class="t-body-strong">Add a receipt photo</span>
        }
      </button>

      <div class="manila-card manila-form">
        <label class="manila-field">
          <span class="manila-field__label">Amount</span>
          <ion-input type="number" inputmode="decimal" placeholder="0.00" [(ngModel)]="amount" class="manila-title-input t-numeric"></ion-input>
        </label>
        <label class="manila-field">
          <span class="manila-field__label">What was it for?</span>
          <ion-input placeholder="Lunch with Harbor Coffee" [(ngModel)]="description" autocapitalize="sentences"></ion-input>
        </label>
        <label class="manila-field">
          <span class="manila-field__label">Date</span>
          <ion-input type="date" [(ngModel)]="incurredOn"></ion-input>
        </label>
        <div class="manila-field">
          <span class="manila-field__label">Category</span>
          <ion-select interface="action-sheet" placeholder="Choose" [(ngModel)]="category">
            @for (c of categories(); track c.id) {
              <ion-select-option [value]="c.name">{{ c.name }}</ion-select-option>
            }
          </ion-select>
        </div>
        <div class="manila-field">
          <span class="manila-field__label">Project (optional)</span>
          <ion-select interface="action-sheet" placeholder="None" [(ngModel)]="projectId">
            <ion-select-option value="">None</ion-select-option>
            @for (p of projects(); track p.id) {
              <ion-select-option [value]="p.id">{{ p.name }}{{ p.client ? ' · ' + p.client.name : '' }}</ion-select-option>
            }
          </ion-select>
        </div>
        <div class="manila-field manila-field--row"><span class="manila-field__label">Reimburse me</span><ion-toggle [(ngModel)]="isReimbursable"></ion-toggle></div>
        <div class="manila-field manila-field--row"><span class="manila-field__label">Bill to the client</span><ion-toggle [(ngModel)]="isBillable"></ion-toggle></div>
      </div>

      @if (error()) {
        <p class="manila-error">{{ error() }}</p>
      }
      <div class="manila-page-pad">
        <ion-button expand="block" [disabled]="saving()" (click)="save()">
          @if (saving()) { <ion-spinner name="crescent"></ion-spinner> } @else { Save expense }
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

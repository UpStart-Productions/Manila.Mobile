import { Component, Input, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import {
  IonHeader,
  IonToolbar,
  IonTitle,
  IonButtons,
  IonButton,
  IonContent,
  IonTextarea,
  IonToggle,
  IonSpinner,
  AlertController,
  ModalController,
} from '@ionic/angular/standalone';
import { LucideAngularModule } from 'lucide-angular';
import { ProjectsService } from '../../core/projects.service';
import { TimerService } from '../../core/timer.service';
import { Project, TimeEntry } from '../../core/models';
import { TimeEntriesService, formatMinutes, parseHours, sameDay } from '../../core/time-entries.service';
import { PickerFieldComponent } from '../../shared/sheets/picker-field.component';
import { PickOption } from '../../shared/sheets/picker-sheet.component';

const LAST_PROJECT_KEY = 'manila.time.lastProject';

/**
 * Add or edit a time entry for a day, Harvest style: project, task, notes and hours.
 * Leave hours empty on today to start a timer instead. Dismisses with role 'saved' after a change.
 * Does not auto-focus hours — bottom sheet + iOS keyboard would cover the form and scroll dismisses the keyboard.
 */
@Component({
  selector: 'app-time-entry-sheet',
  imports: [
    FormsModule,
    LucideAngularModule,
    IonHeader,
    IonToolbar,
    IonTitle,
    IonButtons,
    IonButton,
    IonContent,
    IonTextarea,
    PickerFieldComponent,
    IonToggle,
    IonSpinner,
  ],
  template: `
    <ion-header class="manila-surface">
      <ion-toolbar>
        <ion-title>{{ dayTitle }}</ion-title>
        <ion-buttons slot="end">
          <ion-button (click)="close()" aria-label="Close"><i-lucide name="x" [size]="24"></i-lucide></ion-button>
        </ion-buttons>
      </ion-toolbar>
    </ion-header>
    <ion-content class="manila-surface">
      @if (!isRunning) {
        <div class="manila-card manila-card--pad hours-card">
          <div class="hours-row">
            <div class="manila-chip-row hours-row__chips">
              @for (p of presetButtons; track p.minutes) {
                <button type="button" class="manila-chip" (click)="addMinutes(p.minutes)">{{ p.label }}</button>
              }
            </div>
            <input
              class="hours t-numeric"
              type="text"
              inputmode="decimal"
              placeholder="0:00"
              [(ngModel)]="hours"
              (blur)="normalizeHours()"
            />
          </div>
          @if (!entry && isToday && !hours.trim()) {
            <p class="t-caption t-faint hours-hint">Leave hours empty to start a timer instead.</p>
          }
        </div>
      } @else {
        <p class="manila-note">This timer is still running. You can change project, task, and notes; stop the timer to set hours.</p>
      }

      <div class="manila-card manila-form">
        <app-picker-field label="Project" placeholder="Choose a project" [options]="projectOptions()" [value]="projectId" (valueChange)="projectId = $event; onProject()"></app-picker-field>
        @if (projectTasks().length) {
          <app-picker-field label="Task" placeholder="None" noneLabel="No task" [options]="taskOptions()" [value]="projectTaskId" (valueChange)="projectTaskId = $event; onTask()"></app-picker-field>
        }
        <div class="manila-field">
          <span class="manila-field__label">Notes</span>
          <ion-textarea [autoGrow]="true" [rows]="2" placeholder="What did you work on?" [(ngModel)]="notes" autocapitalize="sentences"></ion-textarea>
        </div>
        <div class="manila-field manila-field--row">
          <span class="manila-field__label">Billable</span>
          <ion-toggle [(ngModel)]="billable" (ionChange)="billableTouched = true"></ion-toggle>
        </div>
      </div>

      @if (error()) {
        <p class="manila-error">{{ error() }}</p>
      }
      @if (entry) {
        <ion-button fill="clear" color="danger" expand="block" (click)="confirmDelete()">Delete entry</ion-button>
      }
      <div class="manila-page-pad manila-form-actions">
        <ion-button expand="block" [disabled]="!canSave() || saving()" (click)="save()">
          @if (saving()) {
            <ion-spinner name="crescent"></ion-spinner>
          } @else {
            {{ primaryLabel() }}
          }
        </ion-button>
      </div>
    </ion-content>
  `,
  styles: [
    `
      .hours-card {
        display: flex;
        flex-direction: column;
        gap: var(--space-2);
      }
      .hours-hint {
        margin: 0;
      }
      /* Preset chips left, hours figure right — one row. */
      .hours-row {
        display: flex;
        align-items: center;
        gap: var(--space-3);
      }
      .hours-row__chips {
        flex: 1 1 0;
        min-width: 0;
        justify-content: flex-start;
        margin-top: 0;
      }
      .hours {
        flex: 0 0 auto;
        width: 5.5rem;
        margin: 0;
        padding: 0;
        border: 0;
        outline: none;
        background: transparent;
        font: var(--t-figure);
        color: var(--manila-navy);
        text-align: end;
      }
      /* Tighter than default form-actions; short sheet, save follows billable. */
      .manila-form-actions {
        padding-top: var(--space-3);
      }
    `,
  ],
})
export class TimeEntrySheet implements OnInit {
  /** The day to log time on (local date). */
  @Input() day = new Date();
  /** Set to edit an existing entry. */
  @Input() entry?: TimeEntry;
  private readonly projectsService = inject(ProjectsService);
  private readonly entries = inject(TimeEntriesService);
  private readonly timer = inject(TimerService);
  private readonly modal = inject(ModalController);
  private readonly alerts = inject(AlertController);

  readonly projects = signal<Project[]>([]);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly presetButtons = [
    { minutes: 15, label: '+15m' },
    { minutes: 30, label: '+30m' },
    { minutes: 60, label: '+1h' },
  ] as const;

  projectId = '';
  projectTaskId = '';
  notes = '';
  hours = '';
  billable = true;
  billableTouched = false;

  readonly projectOptions = computed<PickOption[]>(() =>
    this.projects().map((p) => ({ id: p.id, label: p.name, sub: p.client?.name, color: p.color ?? null })),
  );
  readonly taskOptions = computed<PickOption[]>(() => this.projectTasks().map((t) => ({ id: t.id, label: t.name })));
  readonly projectTasks = computed(() => this.projects().find((p) => p.id === this.projectIdSig())?.tasks ?? []);
  private readonly projectIdSig = signal('');

  get isToday(): boolean {
    return sameDay(this.day, new Date());
  }

  get isRunning(): boolean {
    return !!this.entry && !this.entry.stoppedAt;
  }

  get dayTitle(): string {
    const weekday = this.day.toLocaleDateString(undefined, { weekday: 'long' });
    const month = this.day.toLocaleDateString(undefined, { month: 'long' });
    return `${weekday}, ${month} ${ordinalDay(this.day.getDate())}`;
  }

  canSave(): boolean {
    if (!this.projectId) return false;
    if (this.isRunning) return true;
    if (!this.hours.trim()) return !this.entry && this.isToday;
    return parseHours(this.hours) != null;
  }

  primaryLabel(): string {
    return !this.entry && this.isToday && !this.hours.trim() ? 'Start timer' : 'Save';
  }

  ngOnInit(): void {
    const e = this.entry;
    if (e) {
      this.projectId = e.projectId ?? '';
      this.projectTaskId = e.projectTaskId ?? e.projectTask?.id ?? '';
      this.notes = e.description ?? '';
      this.billable = e.isBillable;
      this.billableTouched = true;
      if (e.stoppedAt && e.durationMin != null) this.hours = formatMinutes(e.durationMin);
    } else {
      this.projectId = localStorage.getItem(LAST_PROJECT_KEY) ?? '';
    }
    this.projectIdSig.set(this.projectId);
    firstValueFrom(this.projectsService.list())
      .then((list) => {
        const active = list.filter((p) => p.isActive || p.id === this.projectId);
        this.projects.set(active);
        if (this.projectId && !active.some((p) => p.id === this.projectId)) this.projectId = '';
        this.projectIdSig.set(this.projectId);
        if (!e) this.applyProjectBillable();
      })
      .catch(() => this.error.set('Your projects did not load.'));
  }

  onProject(): void {
    this.projectIdSig.set(this.projectId);
    this.projectTaskId = '';
    this.applyProjectBillable();
  }

  onTask(): void {
    const t = this.projectTasks().find((x) => x.id === this.projectTaskId);
    if (t && !this.billableTouched) this.billable = t.isBillable;
  }

  addMinutes(min: number): void {
    const current = parseHours(this.hours) ?? 0;
    this.hours = formatMinutes(current + min);
  }

  normalizeHours(): void {
    const m = parseHours(this.hours);
    if (m != null) this.hours = formatMinutes(m);
  }

  async save(): Promise<void> {
    if (!this.canSave() || this.saving()) return;
    this.saving.set(true);
    this.error.set(null);
    localStorage.setItem(LAST_PROJECT_KEY, this.projectId);
    const minutes = parseHours(this.hours);
    const input = {
      day: this.day,
      minutes: minutes ?? 0,
      projectId: this.projectId,
      projectTaskId: this.projectTaskId || null,
      description: this.notes,
      isBillable: this.billable,
    };
    try {
      if (this.entry) {
        if (this.isRunning) {
          await firstValueFrom(
            this.entries.updateDetails(this.entry.id, { projectId: input.projectId, projectTaskId: input.projectTaskId, description: input.description, isBillable: input.isBillable }),
          );
        } else {
          await firstValueFrom(this.entries.update(this.entry.id, input, this.entry.startedAt));
        }
      } else if (minutes == null) {
        await this.timer.start(this.projectId, this.notes.trim() || undefined, {
          projectTaskId: this.projectTaskId || undefined,
          isBillable: this.billable,
        });
      } else {
        await firstValueFrom(this.entries.createManual(input));
      }
      await this.modal.dismiss(null, 'saved');
    } catch (err) {
      this.error.set((err as { error?: { message?: string } })?.error?.message ?? 'That did not save. Try again.');
    } finally {
      this.saving.set(false);
    }
  }

  async confirmDelete(): Promise<void> {
    const e = this.entry;
    if (!e) return;
    const alert = await this.alerts.create({
      header: 'Delete this entry?',
      buttons: [
        { text: 'Cancel', role: 'cancel' },
        {
          text: 'Delete',
          role: 'destructive',
          handler: async () => {
            try {
              await firstValueFrom(this.entries.remove(e.id));
              if (!e.stoppedAt) await this.timer.refresh();
              await this.modal.dismiss(null, 'saved');
            } catch {
              this.error.set('That entry could not be deleted.');
            }
          },
        },
      ],
    });
    await alert.present();
  }

  close(): void {
    void this.modal.dismiss(null, 'cancel');
  }

  private applyProjectBillable(): void {
    if (this.billableTouched) return;
    const p = this.projects().find((x) => x.id === this.projectId);
    if (p) this.billable = p.isBillable;
  }
}

function ordinalDay(day: number): string {
  const mod100 = day % 100;
  const mod10 = day % 10;
  const suffix = mod100 >= 11 && mod100 <= 13 ? 'th' : mod10 === 1 ? 'st' : mod10 === 2 ? 'nd' : mod10 === 3 ? 'rd' : 'th';
  return `${day}${suffix}`;
}

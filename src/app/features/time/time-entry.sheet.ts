import { AfterViewInit, Component, Input, OnInit, ViewChild, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import {
  IonHeader,
  IonToolbar,
  IonTitle,
  IonButtons,
  IonButton,
  IonContent,
  IonInput,
  IonTextarea,
  IonSelect,
  IonSelectOption,
  IonToggle,
  AlertController,
  ModalController,
} from '@ionic/angular/standalone';
import { LucideAngularModule } from 'lucide-angular';
import { ProjectsService } from '../../core/projects.service';
import { TimerService } from '../../core/timer.service';
import { Project, TimeEntry } from '../../core/models';
import { TimeEntriesService, formatMinutes, parseHours, sameDay } from '../../core/time-entries.service';

const LAST_PROJECT_KEY = 'manila.time.lastProject';

/**
 * Add or edit a time entry for a day, Harvest style: project, task, notes and hours.
 * Leave hours empty on today to start a timer instead. Dismisses with role 'saved' after a change.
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
    IonInput,
    IonTextarea,
    IonSelect,
    IonSelectOption,
    IonToggle,
  ],
  template: `
    <ion-header>
      <ion-toolbar>
        <ion-buttons slot="start"><ion-button (click)="close()">Cancel</ion-button></ion-buttons>
        <ion-title>{{ entry ? 'Edit time' : 'New time entry' }}</ion-title>
        <ion-buttons slot="end">
          <ion-button [strong]="true" [disabled]="!canSave() || saving()" (click)="save()">{{ primaryLabel() }}</ion-button>
        </ion-buttons>
      </ion-toolbar>
    </ion-header>
    <ion-content class="sheet">
      <p class="day">{{ dayLabel }}</p>
      @if (!isRunning) {
        <div class="hours-card">
          <ion-input #hoursInput class="hours" inputmode="decimal" placeholder="0:00" [(ngModel)]="hours" (ionBlur)="normalizeHours()"></ion-input>
          <span class="hours-hint">Hours, like 1:30 or 1.5</span>
          <div class="presets">
            @for (p of presets; track p) {
              <button type="button" class="preset" (click)="addMinutes(p)">+{{ p < 60 ? p + 'm' : p / 60 + 'h' }}</button>
            }
          </div>
        </div>
      } @else {
        <p class="running-note">This timer is running. Stop it on the Time screen to set its hours.</p>
      }


      <div class="manila-card form">
        <div class="field">
          <span>Project</span>
          <ion-select interface="action-sheet" placeholder="Choose a project" [(ngModel)]="projectId" (ionChange)="onProject()">
            @for (p of projects(); track p.id) {
              <ion-select-option [value]="p.id">{{ p.name }}{{ p.client ? ' · ' + p.client.name : '' }}</ion-select-option>
            }
          </ion-select>
        </div>
        @if (projectTasks().length) {
          <div class="field">
            <span>Task</span>
            <ion-select interface="action-sheet" placeholder="None" [(ngModel)]="projectTaskId" (ionChange)="onTask()">
              <ion-select-option value="">None</ion-select-option>
              @for (t of projectTasks(); track t.id) {
                <ion-select-option [value]="t.id">{{ t.name }}</ion-select-option>
              }
            </ion-select>
          </div>
        }
        <div class="field">
          <span>Notes</span>
          <ion-textarea [autoGrow]="true" [rows]="2" placeholder="What did you work on?" [(ngModel)]="notes" autocapitalize="sentences"></ion-textarea>
        </div>
        <div class="field row">
          <span>Billable</span>
          <ion-toggle [(ngModel)]="billable" (ionChange)="billableTouched = true"></ion-toggle>
        </div>
      </div>

      @if (!entry && isToday && !hours.trim()) {
        <p class="timer-note">Leave hours empty to start a timer instead.</p>
      }
      @if (error()) {
        <p class="error">{{ error() }}</p>
      }
      @if (entry) {
        <button type="button" class="delete" (click)="confirmDelete()">Delete entry</button>
      }
    </ion-content>
  `,
  styles: [
    `
      .sheet {
        --background: var(--manila-page);
      }
      .day {
        margin: 1rem 1.25rem 0.5rem;
        font-weight: 600;
        color: var(--manila-navy);
      }
      .form {
        padding: 0.25rem 1rem;
      }
      .field {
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
      .hours-card {
        display: flex;
        flex-direction: column;
        align-items: center;
        margin: 0 1rem 0.75rem;
        padding: 1rem;
        border: 1px solid var(--manila-border);
        border-radius: 1rem;
        background: #ffffff;
      }
      .hours {
        --padding-start: 0;
        --padding-end: 0;
        max-width: 10rem;
        text-align: center;
        font-size: 2.5rem;
        font-weight: 700;
        color: var(--manila-navy);
        font-variant-numeric: tabular-nums;
      }
      .hours-hint {
        font-size: 0.8125rem;
        color: var(--manila-text-faint);
      }
      .presets {
        display: flex;
        gap: 0.375rem;
        margin-top: 0.75rem;
      }
      .preset {
        padding: 0.375rem 0.75rem;
        border: 0;
        border-radius: 999px;
        background: var(--manila-ocean-50);
        color: var(--manila-ocean-dark);
        font: inherit;
        font-size: 0.875rem;
        font-weight: 600;
      }
      .timer-note,
      .running-note {
        margin: 0.75rem 1.25rem 0;
        font-size: 0.875rem;
        color: var(--manila-text-muted);
        text-align: center;
      }
      .error {
        margin: 0.75rem 1.25rem 0;
        color: var(--manila-coral-dark);
        text-align: center;
      }
      .delete {
        display: block;
        margin: 1.5rem auto;
        padding: 0.625rem 1rem;
        border: 0;
        background: none;
        color: var(--manila-coral-dark);
        font: inherit;
        font-weight: 600;
      }
    `,
  ],
})
export class TimeEntrySheet implements OnInit, AfterViewInit {
  /** The day to log time on (local date). */
  @Input() day = new Date();
  /** Set to edit an existing entry. */
  @Input() entry?: TimeEntry;
  @ViewChild('hoursInput') private hoursInput?: IonInput;

  private readonly projectsService = inject(ProjectsService);
  private readonly entries = inject(TimeEntriesService);
  private readonly timer = inject(TimerService);
  private readonly modal = inject(ModalController);
  private readonly alerts = inject(AlertController);

  readonly projects = signal<Project[]>([]);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly presets = [15, 30, 60];

  projectId = '';
  projectTaskId = '';
  notes = '';
  hours = '';
  billable = true;
  billableTouched = false;

  readonly projectTasks = computed(() => this.projects().find((p) => p.id === this.projectIdSig())?.tasks ?? []);
  private readonly projectIdSig = signal('');

  get isToday(): boolean {
    return sameDay(this.day, new Date());
  }

  get isRunning(): boolean {
    return !!this.entry && !this.entry.stoppedAt;
  }

  get dayLabel(): string {
    return this.day.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });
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

  ngAfterViewInit(): void {
    if (!this.entry) setTimeout(() => void this.hoursInput?.setFocus(), 450);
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

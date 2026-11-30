import { AfterViewInit, Component, Input, OnInit, ViewChild, inject, signal } from '@angular/core';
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
  IonSelect,
  IonSelectOption,
  IonToggle,
  IonDatetime,
  ModalController,
  ToastController,
} from '@ionic/angular/standalone';
import { LucideAngularModule } from 'lucide-angular';
import { TasksService } from '../../core/tasks.service';
import { AuthService } from '../../core/auth.service';
import { Task, TaskSection, TmProjectSummary } from '../../core/models';

type DuePreset = 'none' | 'today' | 'tomorrow' | 'nextweek' | 'pick';

function isoDay(offsetDays: number): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

/** Quick add a task (Asana's "+"). Returns the created task through modal dismiss data. */
@Component({
  selector: 'app-task-add',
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
    IonSelect,
    IonSelectOption,
    IonToggle,
    IonDatetime,
  ],
  template: `
    <ion-header>
      <ion-toolbar>
        <ion-buttons slot="start"><ion-button (click)="close()">Cancel</ion-button></ion-buttons>
        <ion-title>New task</ion-title>
        <ion-buttons slot="end">
          <ion-button [strong]="true" [disabled]="!name.trim() || !projectId || saving()" (click)="save()">Add</ion-button>
        </ion-buttons>
      </ion-toolbar>
    </ion-header>
    <ion-content>
      <div class="manila-hero">
        <ion-textarea
          #nameInput
          class="manila-title-input"
          placeholder="Task name"
          [autoGrow]="true"
          [rows]="1"
          [(ngModel)]="name"
          enterkeyhint="done"
          (keydown.enter)="$event.preventDefault(); save()"
        ></ion-textarea>
      </div>

      <div class="manila-card manila-form">
        <div class="manila-field">
          <span class="manila-field__label">Project</span>
          <ion-select interface="action-sheet" placeholder="Choose a project" [(ngModel)]="projectId" (ionChange)="onProject()">
            @for (p of projects(); track p.id) {
              <ion-select-option [value]="p.id">{{ p.name }}{{ p.client ? ' · ' + p.client.name : '' }}</ion-select-option>
            }
          </ion-select>
        </div>
        @if (sections().length) {
          <div class="manila-field">
            <span class="manila-field__label">Section</span>
            <ion-select interface="action-sheet" placeholder="None" [(ngModel)]="sectionId">
              <ion-select-option value="">None</ion-select-option>
              @for (s of sections(); track s.id) {
                <ion-select-option [value]="s.id">{{ s.name }}</ion-select-option>
              }
            </ion-select>
          </div>
        }
        <div class="manila-field">
          <span class="manila-field__label">Due</span>
          <div class="manila-chip-row">
            @for (c of dueChips; track c.key) {
              <button type="button" class="manila-chip manila-chip--outline" [class.manila-chip--selected]="due === c.key" (click)="due = c.key">{{ c.label }}</button>
            }
          </div>
          @if (due === 'pick') {
            <ion-datetime presentation="date" [firstDayOfWeek]="1" [value]="picked" (ionChange)="picked = $any($event).detail.value"></ion-datetime>
          }
        </div>
        <div class="manila-field manila-field--row"><span class="manila-field__label">Assign to me</span><ion-toggle [(ngModel)]="assignToMe"></ion-toggle></div>
      </div>
      @if (error()) {
        <p class="manila-error">{{ error() }}</p>
      }
    </ion-content>
  `,
})
export class TaskAddSheet implements OnInit, AfterViewInit {
  @Input() projectId = '';
  @Input() sectionId = '';
  @ViewChild('nameInput') private nameInput?: IonTextarea;

  private readonly tasksService = inject(TasksService);
  private readonly auth = inject(AuthService);
  private readonly modal = inject(ModalController);
  private readonly toasts = inject(ToastController);

  readonly projects = signal<TmProjectSummary[]>([]);
  readonly sections = signal<TaskSection[]>([]);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);

  readonly dueChips: { key: DuePreset; label: string }[] = [
    { key: 'none', label: 'No date' },
    { key: 'today', label: 'Today' },
    { key: 'tomorrow', label: 'Tomorrow' },
    { key: 'nextweek', label: 'Next week' },
    { key: 'pick', label: 'Pick a date' },
  ];

  name = '';
  due: DuePreset = 'none';
  picked = isoDay(0);
  assignToMe = true;

  ngOnInit(): void {
    firstValueFrom(this.tasksService.projects())
      .then((list) => {
        this.projects.set(list.filter((p) => p.isActive));
        if (!this.projectId && list.length === 1) this.projectId = list[0].id;
      })
      .catch(() => this.error.set('Your projects did not load.'));
    if (this.projectId) this.onProject(true);
  }

  ngAfterViewInit(): void {
    setTimeout(() => void this.nameInput?.setFocus(), 400);
  }

  onProject(keepSection = false): void {
    if (!keepSection) this.sectionId = '';
    this.sections.set([]);
    if (!this.projectId) return;
    firstValueFrom(this.tasksService.project(this.projectId))
      .then((p) => this.sections.set(p.sections))
      .catch(() => undefined);
  }

  async save(): Promise<void> {
    const name = this.name.trim();
    if (!name || !this.projectId || this.saving()) return;
    this.saving.set(true);
    this.error.set(null);
    const dueOn =
      this.due === 'today' ? isoDay(0) : this.due === 'tomorrow' ? isoDay(1) : this.due === 'nextweek' ? isoDay(7) : this.due === 'pick' ? this.picked.slice(0, 10) : null;
    try {
      const task: Task = await firstValueFrom(
        this.tasksService.create({
          projectId: this.projectId,
          sectionId: this.sectionId || null,
          name,
          dueOn,
          assigneeId: this.assignToMe ? this.auth.currentUser()?.id ?? null : null,
        }),
      );
      const t = await this.toasts.create({ message: 'Task added.', duration: 1600, position: 'top' });
      await t.present();
      await this.modal.dismiss(task, 'created');
    } catch (err) {
      this.error.set((err as { error?: { message?: string } })?.error?.message ?? 'That task did not save.');
    } finally {
      this.saving.set(false);
    }
  }

  close(): void {
    void this.modal.dismiss(null, 'cancel');
  }
}

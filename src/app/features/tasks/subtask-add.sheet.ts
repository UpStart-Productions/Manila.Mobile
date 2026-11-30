import { AfterViewInit, Component, Input, ViewChild, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { IonInput, IonDatetime, IonButton, ActionSheetController, ModalController, ToastController } from '@ionic/angular/standalone';
import { LucideAngularModule } from 'lucide-angular';
import { TasksService, dueLabel } from '../../core/tasks.service';
import { AuthService } from '../../core/auth.service';
import { Person, Task } from '../../core/models';

/**
 * Add a subtask from a bottom sheet (Asana style): name, assignee, due date, Create.
 * Stays open after each one so several can be added in a row; dismisses with the created tasks.
 */
@Component({
  selector: 'app-subtask-add',
  imports: [FormsModule, LucideAngularModule, IonInput, IonDatetime, IonButton],
  template: `
    <div class="manila-sheet">
      <ion-input
        #nameInput
        class="manila-title-input"
        placeholder="Subtask name…"
        [(ngModel)]="name"
        enterkeyhint="done"
        autocapitalize="sentences"
        (keydown.enter)="create()"
      ></ion-input>

      <div class="facts">
        <button type="button" class="manila-row" (click)="pickAssignee()">
          <span class="manila-avatar manila-avatar--empty"><i-lucide name="user-round" [size]="18"></i-lucide></span>
          <span class="manila-row__title">{{ assignee()?.name ?? 'Unassigned' }}</span>
        </button>
        <button type="button" class="manila-row" (click)="dateOpen.set(!dateOpen())">
          <span class="manila-avatar manila-avatar--empty"><i-lucide name="calendar-days" [size]="18"></i-lucide></span>
          <span class="manila-row__title">{{ dueOn() ? dueText() : 'Due date' }}</span>
        </button>
      </div>

      @if (dateOpen()) {
        <ion-datetime presentation="date" [firstDayOfWeek]="1" [value]="dueOn() ?? today" (ionChange)="setDue($any($event).detail.value)"></ion-datetime>
        @if (dueOn()) {
          <ion-button fill="clear" color="danger" size="small" (click)="setDue(null)">Remove date</ion-button>
        }
      }

      <div class="manila-sheet-actions">
        @if (added() > 0) {
          <span class="t-secondary t-success">{{ added() }} added</span>
        }
        <ion-button fill="clear" [strong]="true" [disabled]="!name.trim() || saving()" (click)="create()">Create</ion-button>
      </div>
    </div>
  `,
  styles: [
    `
      /* Assignee and due date side by side, edge to edge with the sheet. */
      .facts {
        display: grid;
        grid-template-columns: 1fr 1fr;
        margin: var(--space-3) calc(-1 * var(--space-4)) 0;
      }
      .facts .manila-row {
        border: 0;
      }
      .manila-sheet-actions {
        align-items: center;
      }
    `,
  ],
})
export class SubtaskAddSheet implements AfterViewInit {
  @Input({ required: true }) parent!: Pick<Task, 'id' | 'projectId'>;
  /** Called with each subtask as it's created, so the task screen updates live. */
  @Input() onCreated?: (task: Task) => void;
  @ViewChild('nameInput') private nameInput?: IonInput;

  private readonly tasks = inject(TasksService);
  private readonly auth = inject(AuthService);
  private readonly sheets = inject(ActionSheetController);
  private readonly modal = inject(ModalController);
  private readonly toasts = inject(ToastController);

  readonly today = new Date().toISOString().slice(0, 10);
  readonly assignee = signal<Person | null>(null);
  readonly dueOn = signal<string | null>(null);
  readonly dateOpen = signal(false);
  readonly saving = signal(false);
  readonly added = signal(0);
  private readonly created: Task[] = [];
  name = '';

  ngAfterViewInit(): void {
    // Take over the keyboard from the task screen's stand-in input right away.
    void this.nameInput?.setFocus();
    setTimeout(() => void this.nameInput?.setFocus(), 50);
  }

  dueText(): string {
    return dueLabel({ dueOn: this.dueOn() }) ?? '';
  }

  setDue(value: string | null): void {
    this.dueOn.set(value ? value.slice(0, 10) : null);
    this.dateOpen.set(false);
  }

  async pickAssignee(): Promise<void> {
    let people: Person[] = [];
    try {
      people = await firstValueFrom(this.tasks.people(this.parent.projectId));
    } catch {
      /* just me */
    }
    const me = this.auth.currentUser();
    if (me && !people.some((p) => p.id === me.id)) people = [{ id: me.id, name: me.name, avatarUrl: me.avatarUrl }, ...people];
    const sheet = await this.sheets.create({
      header: 'Assign to',
      buttons: [
        ...people.map((p) => ({ text: p.id === me?.id ? `${p.name} (me)` : p.name, handler: () => void this.assignee.set(p) })),
        { text: 'Unassigned', handler: () => void this.assignee.set(null) },
        { text: 'Cancel', role: 'cancel' },
      ],
    });
    await sheet.present();
  }

  async create(): Promise<void> {
    const name = this.name.trim();
    if (!name || this.saving()) return;
    this.saving.set(true);
    try {
      const task = await firstValueFrom(
        this.tasks.create({
          projectId: this.parent.projectId,
          parentTaskId: this.parent.id,
          name,
          assigneeId: this.assignee()?.id ?? null,
          dueOn: this.dueOn(),
        }),
      );
      this.created.push(task);
      this.onCreated?.(task);
      this.added.update((n) => n + 1);
      this.name = '';
      void this.nameInput?.setFocus();
    } catch {
      const t = await this.toasts.create({ message: 'That subtask did not save.', duration: 2000, position: 'top', color: 'danger' });
      await t.present();
    } finally {
      this.saving.set(false);
    }
  }

  /** Called by the page when the sheet closes. */
  results(): Task[] {
    return this.created;
  }

  close(): void {
    void this.modal.dismiss(this.created, 'done');
  }
}

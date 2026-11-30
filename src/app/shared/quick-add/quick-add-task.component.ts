import { Component, ElementRef, OnInit, ViewChild, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { IonButton } from '@ionic/angular/standalone';
import { LucideAngularModule } from 'lucide-angular';
import { TasksService, dueLabel } from '../../core/tasks.service';
import { AuthService } from '../../core/auth.service';
import { Person, Task, TaskSection, TmProjectSummary } from '../../core/models';
import { resolveAssetUrl } from '../../core/asset-url.util';
import { PickerService } from '../sheets/picker.service';
import { DatePickerService } from '../sheets/date-picker.service';
import { initials, personColor } from '../initials';
import { QuickAddOptions, QuickAddTaskService } from './quick-add-task.service';

/**
 * The one "Add task" sheet for the whole app (Asana style), for tasks and subtasks. It lives once in the app root and is
 * always in the page, so a tap can focus its name box in the same instant: the keyboard and the
 * sheet come up together. Ionic modals can't do that (they present after the tap and move focus,
 * which made the keyboard arrive early or flicker). Open it with QuickAddTaskService.open().
 *
 * It moves with the keyboard like everything else (core/keyboard-layout.ts): no special handling.
 */
@Component({
  selector: 'app-quick-add-task',
  imports: [FormsModule, LucideAngularModule, IonButton],
  host: { class: 'manila-inline-sheet', '[class.is-open]': 'open()' },
  template: `
    <div class="manila-inline-sheet__backdrop" (click)="close()"></div>
    <div class="manila-inline-sheet__panel" role="dialog" aria-label="New task">
      <span class="manila-inline-sheet__handle" aria-hidden="true"></span>

      <div class="manila-meta context">
        @if (parent(); as p) {
          <span><i-lucide name="list-tree" [size]="16"></i-lucide>Subtask of {{ p.name }}</span>
        } @else {
          <span><i-lucide name="circle-check" [size]="16"></i-lucide>Task</span>
          <button type="button" class="manila-btn manila-btn--text" (click)="pickProject()">
            <i-lucide name="folder-kanban" [size]="16"></i-lucide>{{ projectName() || 'Choose a project' }}
          </button>
          @if (sections().length) {
            <button type="button" class="manila-btn manila-btn--text" (click)="pickSection()">{{ sectionName() || 'No section' }}</button>
          }
        }
      </div>

      <textarea
        #nameInput
        class="name t-heading"
        rows="1"
        [placeholder]="parent() ? 'Subtask name…' : 'Task name…'"
        autocapitalize="sentences"
        enterkeyhint="done"
        [(ngModel)]="name"
        (input)="grow()"
        (keydown.enter)="$event.preventDefault(); save()"
      ></textarea>

      <div class="facts">
        <button type="button" class="manila-row" (click)="pickAssignee()">
          @if (assignee(); as a) {
            <span class="manila-avatar" [class]="a.avatarUrl ? '' : color(a.name)">
              @if (a.avatarUrl) { <img [src]="asset(a.avatarUrl)" alt="" /> } @else { {{ initials(a.name) }} }
            </span>
            <span class="manila-row__title">{{ a.name }}</span>
          } @else {
            <span class="manila-avatar manila-avatar--empty"><i-lucide name="user-round-plus" [size]="18"></i-lucide></span>
            <span class="manila-row__title">Unassigned</span>
          }
        </button>
        <button type="button" class="manila-row" (click)="pickDate()">
          <span class="manila-avatar manila-avatar--empty"><i-lucide name="calendar-days" [size]="18"></i-lucide></span>
          <span class="manila-row__title">{{ dueOn() ? dueText() : 'Due date' }}</span>
        </button>
      </div>

      @if (error()) {
        <p class="manila-error">{{ error() }}</p>
      }

      <div class="tools">
        <button type="button" class="manila-icon-btn" aria-label="Assignee" (click)="pickAssignee()"><i-lucide name="user-round" [size]="22"></i-lucide></button>
        <button type="button" class="manila-icon-btn" aria-label="Due date" (click)="pickDate()"><i-lucide name="calendar-days" [size]="22"></i-lucide></button>
        @if (added() > 0) {
          <span class="t-secondary t-success added">{{ added() }} added</span>
        }
        <ion-button fill="clear" [strong]="true" class="create" [disabled]="!name.trim() || !projectId() || saving()" (click)="save()">Create</ion-button>
      </div>
    </div>
  `,
  styles: [
    `
      /* "Task · Project · Section" line above the name. */
      .context {
        align-items: center;
        margin: 0 0 var(--space-2);
      }
      .context .manila-btn {
        gap: var(--space-1);
        padding: 0;
        color: var(--manila-text-muted);
        font: var(--t-secondary);
      }
      /* A plain textarea (not ion-textarea) so it can take focus synchronously in the tap. */
      .name {
        display: block;
        width: 100%;
        padding: var(--space-1) 0;
        border: 0;
        outline: none;
        resize: none;
        background: transparent;
        color: var(--manila-navy);
      }
      .name::placeholder {
        color: var(--manila-text-faint);
      }
      /* Assignee and due date side by side, edge to edge with the sheet. */
      .facts {
        display: grid;
        grid-template-columns: 1fr 1fr;
        margin: var(--space-2) calc(-1 * var(--space-4)) 0;
      }
      .facts .manila-row {
        border: 0;
      }
      /* Icon tools on the left, Create on the right, sitting on the keyboard. */
      .tools {
        display: flex;
        align-items: center;
        gap: var(--space-2);
        margin-top: var(--space-2);
      }
      .tools .added {
        margin-left: auto;
      }
      .tools .create {
        margin-left: auto;
      }
      .tools .added + .create {
        margin-left: 0;
      }
    `,
  ],
})
export class QuickAddTaskComponent implements OnInit {
  @ViewChild('nameInput', { static: true }) private nameInput!: ElementRef<HTMLTextAreaElement>;

  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly service = inject(QuickAddTaskService);
  private readonly tasksService = inject(TasksService);
  private readonly auth = inject(AuthService);
  private readonly picker = inject(PickerService);
  private readonly dates = inject(DatePickerService);

  readonly open = signal(false);
  readonly projects = signal<TmProjectSummary[]>([]);
  readonly sections = signal<TaskSection[]>([]);
  readonly people = signal<Person[]>([]);
  readonly projectId = signal('');
  readonly sectionId = signal('');
  readonly assignee = signal<Person | null>(null);
  readonly dueOn = signal<string | null>(null);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly parent = signal<QuickAddOptions['parent'] | null>(null);
  readonly added = signal(0);
  readonly initials = initials;
  readonly asset = resolveAssetUrl;
  name = '';

  readonly projectName = computed(() => this.projects().find((p) => p.id === this.projectId())?.name ?? '');
  readonly sectionName = computed(() => this.sections().find((s) => s.id === this.sectionId())?.name ?? '');

  private resolve: ((task: Task | null) => void) | null = null;
  private onCreated?: (task: Task) => void;
  private lastCreated: Task | null = null;
  private projectsLoaded = false;

  ngOnInit(): void {
    this.service.register(this);
  }

  /**
   * Called synchronously from the tap. Shows the sheet and focuses the name box in the same tick,
   * so iOS raises the keyboard while the sheet slides up.
   */
  show(opts: QuickAddOptions): Promise<Task | null> {
    this.resolve?.(null);
    this.name = '';
    this.assignee.set(null);
    this.dueOn.set(null);
    this.error.set(null);
    this.added.set(0);
    this.lastCreated = null;
    this.parent.set(opts.parent ?? null);
    this.onCreated = opts.onCreated;
    this.sectionId.set(opts.sectionId ?? '');
    this.setProject(opts.parent?.projectId ?? opts.projectId ?? '', true);

    // Synchronous DOM update + focus (Angular's change detection would be a tick too late).
    this.host.nativeElement.classList.add('is-open');
    const input = this.nameInput.nativeElement;
    input.value = '';
    input.style.height = '';
    input.focus({ preventScroll: true });
    this.open.set(true);

    if (!this.projectsLoaded) this.loadProjects();
    return new Promise((resolve) => (this.resolve = resolve));
  }

  close(task: Task | null = this.lastCreated): void {
    this.nameInput.nativeElement.blur();
    this.host.nativeElement.classList.remove('is-open');
    this.open.set(false);
    this.resolve?.(task);
    this.resolve = null;
  }

  /** Grow the name box with its text (one line to a few). */
  grow(): void {
    const el = this.nameInput.nativeElement;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  }

  color(name: string): string {
    return personColor(name);
  }

  dueText(): string {
    return dueLabel({ dueOn: this.dueOn() }) ?? '';
  }

  async pickProject(): Promise<void> {
    const id = await this.withPicker(() =>
      this.picker.pick({
        title: 'Project',
        options: this.projects().map((p) => ({ id: p.id, label: p.name, sub: p.client?.name, color: p.color ?? null })),
        selectedId: this.projectId() || null,
      }),
    );
    if (id) this.setProject(id, false);
  }

  async pickSection(): Promise<void> {
    const id = await this.withPicker(() =>
      this.picker.pick({
        title: 'Section',
        options: this.sections().map((s) => ({ id: s.id, label: s.name })),
        selectedId: this.sectionId() || null,
        none: { label: 'No section', icon: 'circle-dashed' },
      }),
    );
    if (id !== undefined) this.sectionId.set(id ?? '');
  }

  async pickAssignee(): Promise<void> {
    const id = await this.withPicker(() =>
      this.picker.pick({
        title: 'Assignee',
        options: this.people().map((p) => ({ id: p.id, label: p.name, sub: p.email, person: true, avatarUrl: p.avatarUrl, tag: p.isGuest ? 'Guest' : null })),
        selectedId: this.assignee()?.id ?? null,
        none: { label: 'No assignee' },
        search: true,
        searchPlaceholder: 'Name or email',
      }),
    );
    if (id !== undefined) this.assignee.set(this.people().find((p) => p.id === id) ?? null);
  }

  async pickDate(): Promise<void> {
    const value = await this.withPicker(() => this.dates.pick(this.dueOn()));
    if (value !== undefined) this.dueOn.set(value);
  }

  async save(): Promise<void> {
    const name = this.name.trim();
    if (!name || !this.projectId() || this.saving()) return;
    this.saving.set(true);
    this.error.set(null);
    try {
      const task = await firstValueFrom(
        this.tasksService.create({
          projectId: this.projectId(),
          sectionId: this.parent() ? null : this.sectionId() || null,
          parentTaskId: this.parent()?.id ?? null,
          name,
          dueOn: this.dueOn(),
          assigneeId: this.assignee()?.id ?? null,
        }),
      );
      this.onCreated?.(task);
      if (this.parent()) {
        // Subtasks: stay open for the next one (Asana style).
        this.lastCreated = task;
        this.added.update((n) => n + 1);
        this.name = '';
        this.nameInput.nativeElement.value = '';
        this.grow();
        this.nameInput.nativeElement.focus({ preventScroll: true });
      } else {
        this.close(task);
      }
    } catch (err) {
      this.error.set((err as { error?: { message?: string } })?.error?.message ?? 'That task did not save.');
    } finally {
      this.saving.set(false);
    }
  }

  /** Lower the keyboard while a picker is up (it would cover it), then bring it back for the name. */
  private async withPicker<T>(open: () => Promise<T>): Promise<T> {
    this.nameInput.nativeElement.blur();
    const result = await open();
    if (this.open()) this.nameInput.nativeElement.focus({ preventScroll: true });
    return result;
  }

  private loadProjects(): void {
    firstValueFrom(this.tasksService.projects())
      .then((list) => {
        this.projectsLoaded = true;
        this.projects.set(list.filter((p) => p.isActive));
        if (!this.projectId() && this.projects().length === 1) this.setProject(this.projects()[0].id, false);
      })
      .catch(() => this.error.set('Your projects did not load.'));
  }

  private setProject(id: string, keepSection: boolean): void {
    const changed = id !== this.projectId();
    this.projectId.set(id);
    if (!keepSection) this.sectionId.set('');
    if (!changed && this.sections().length) return;
    this.sections.set([]);
    this.people.set([]);
    if (!id) return;
    firstValueFrom(this.tasksService.project(id))
      .then((p) => this.sections.set(p.sections))
      .catch(() => undefined);
    const me = this.auth.currentUser();
    firstValueFrom(this.tasksService.people(id))
      .catch(() => [] as Person[])
      .then((people) => {
        if (me && !people.some((p) => p.id === me.id)) people = [{ id: me.id, name: me.name, avatarUrl: me.avatarUrl, email: me.email }, ...people];
        this.people.set(people);
      });
  }
}

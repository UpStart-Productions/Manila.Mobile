import { Component, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import {
  IonContent,
  IonSegment,
  IonSegmentButton,
  IonLabel,
  IonRefresher,
  IonRefresherContent,
  IonList,
  IonSkeletonText,
  RefresherCustomEvent,
  ToastController,
  ViewWillEnter,
} from '@ionic/angular/standalone';
import { LucideAngularModule } from 'lucide-angular';
import { Task } from '../../core/models';
import { DueBucket, TasksService, dueBucket } from '../../core/tasks.service';
import { MainHeaderComponent } from '../../shared/main-header.component';
import { MenuItem, OverlaysService } from '../../core/overlays.service';
import { Router } from '@angular/router';
import { TaskRowComponent } from '../../shared/task-row.component';
import { toggleTaskCompleted } from '../../shared/task-toggle';
import { apiErrorMessage } from '../../shared/initials';

const OPEN_GROUPS: { key: DueBucket; label: string }[] = [
  { key: 'overdue', label: 'Overdue' },
  { key: 'today', label: 'Today' },
  { key: 'upcoming', label: 'Next 7 days' },
  { key: 'later', label: 'Later' },
  { key: 'none', label: 'No due date' },
];

@Component({
  selector: 'app-tasks',
  templateUrl: 'tasks.page.html',
  styles: [
    `
      .segment-toolbar {
        padding: 0.25rem 1rem 0.5rem;
      }
      ion-segment {
        width: 100%;
      }
    `,
  ],
  imports: [
    LucideAngularModule,
    TaskRowComponent,
    MainHeaderComponent,
    IonContent,
    IonSegment,
    IonSegmentButton,
    IonLabel,
    IonRefresher,
    IonRefresherContent,
    IonList,
    IonSkeletonText,
  ],
})
export class TasksPage implements ViewWillEnter {
  readonly tasks = signal<Task[]>([]);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly busy = signal(new Set<string>());
  readonly view = signal<'open' | 'done'>('open');

  /** Ids completed in this visit: they stay in the Open list (checked) until the next refresh. */
  private readonly justCompleted = new Set<string>();

  private readonly overlays = inject(OverlaysService);

  readonly menu: MenuItem[] = [
    { label: 'New task', handler: () => this.addTask() },
    { label: 'Show open tasks', handler: () => this.view.set('open') },
    { label: 'Show done this week', handler: () => this.view.set('done') },
    { label: 'Browse projects', handler: () => void this.router.navigate(['/projects']) },
  ];

  readonly openCount = computed(() => this.tasks().filter((t) => !t.isCompleted).length);

  readonly groups = computed(() => {
    const tasks = this.tasks();
    if (this.view() === 'done') {
      const done = tasks
        .filter((t) => t.isCompleted)
        .sort((a, b) => (b.completedAt ?? '').localeCompare(a.completedAt ?? ''));
      return done.length ? [{ key: 'done', label: 'Completed', items: done }] : [];
    }
    const open = tasks.filter((t) => !t.isCompleted || this.justCompleted.has(t.id));
    return OPEN_GROUPS.map((g) => ({ ...g, items: open.filter((t) => dueBucket(t) === g.key) })).filter(
      (g) => g.items.length,
    );
  });

  constructor(
    private readonly tasksService: TasksService,
    private readonly toasts: ToastController,
    private readonly router: Router,
  ) {}

  ionViewWillEnter(): void {
    // Reload every visit so changes made on the web show up without a pull.
    void this.load(this.tasks().length === 0);
  }

  async refresh(event: RefresherCustomEvent): Promise<void> {
    await this.load(false);
    await event.target.complete();
  }

  openTask(task: Task): void {
    void this.router.navigate(['/tasks', task.id]);
  }

  async addTask(): Promise<void> {
    const created = await this.overlays.addTask();
    if (created) await this.load(false);
  }

  async toggle(task: Task): Promise<void> {
    if (!task.isCompleted) this.justCompleted.add(task.id);
    await toggleTaskCompleted(task, this.tasks, this.busy, this.tasksService, this.toasts);
  }

  private async load(showSkeleton: boolean): Promise<void> {
    if (showSkeleton) this.loading.set(true);
    try {
      const tasks = await firstValueFrom(this.tasksService.mine(7));
      this.justCompleted.clear();
      this.tasks.set(tasks);
      this.error.set(null);
    } catch (err) {
      this.error.set(apiErrorMessage(err, 'your tasks'));
    } finally {
      this.loading.set(false);
    }
  }
}

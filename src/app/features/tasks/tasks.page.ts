import { Component, computed, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import {
  IonContent,
  IonLabel,
  IonItem,
  IonButton,
  IonRefresher,
  IonRefresherContent,
  IonList,
  RefresherCustomEvent,
  ToastController,
  ViewWillEnter,
} from '@ionic/angular/standalone';
import { LucideAngularModule } from 'lucide-angular';
import { Task, TmProjectSummary } from '../../core/models';
import { TasksService, dueBucket } from '../../core/tasks.service';
import { MainHeaderComponent } from '../../shared/main-header.component';
import { MenuItem } from '../../core/overlays.service';
import { Router, RouterLink } from '@angular/router';
import { TaskRowComponent } from '../../shared/task-row.component';
import { toggleTaskCompleted } from '../../shared/task-toggle';
import { apiErrorMessage } from '../../shared/initials';
import { ProjectIconComponent } from '../../shared/project-icon.component';
import { SkeletonListComponent } from '../../shared/skeleton-list.component';

/** The Tasks tab: my overdue tasks on top, then the projects that have open tasks. */
@Component({
  selector: 'app-tasks',
  templateUrl: 'tasks.page.html',
  imports: [ProjectIconComponent, 
    LucideAngularModule,
    TaskRowComponent,
    MainHeaderComponent,
    IonContent,
    IonLabel,
    IonItem,
    IonButton,
    RouterLink,
    IonRefresher,
    IonRefresherContent,
    IonList,
    SkeletonListComponent,
  ],
})
export class TasksPage implements ViewWillEnter {
  readonly tasks = signal<Task[]>([]);
  readonly allProjects = signal<TmProjectSummary[]>([]);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly busy = signal(new Set<string>());

  /** Ids completed in this visit: they stay in the list (checked) until the next refresh. */
  private readonly justCompleted = new Set<string>();

  readonly menu: MenuItem[] = [
    { label: 'All projects', icon: 'folder-open', handler: () => void this.router.navigate(['/tabs/projects']) },
  ];

  /** My overdue tasks, oldest first. */
  readonly overdue = computed(() =>
    this.tasks()
      .filter((t) => (!t.isCompleted || this.justCompleted.has(t.id)) && dueBucket(t) === 'overdue')
      .sort((a, b) => (a.dueOn ?? '').localeCompare(b.dueOn ?? '')),
  );

  /** Active projects that have open tasks, by name. */
  readonly projects = computed(() =>
    this.allProjects()
      .filter((p) => p.isActive && p.openTaskCount > 0)
      .sort((a, b) => a.name.localeCompare(b.name)),
  );

  constructor(
    private readonly tasksService: TasksService,
    private readonly toasts: ToastController,
    private readonly router: Router,
  ) {}

  ionViewWillEnter(): void {
    // Reload every visit so changes made on the web show up without a pull.
    void this.load(this.tasks().length === 0 && this.allProjects().length === 0);
  }

  async refresh(event: RefresherCustomEvent): Promise<void> {
    await this.load(false);
    await event.target.complete();
  }

  openTask(task: Task): void {
    void this.router.navigate(['/tabs/tasks', task.id]);
  }

  async toggle(task: Task): Promise<void> {
    if (!task.isCompleted) this.justCompleted.add(task.id);
    await toggleTaskCompleted(task, this.tasks, this.busy, this.tasksService, this.toasts);
  }

  private async load(showSkeleton: boolean): Promise<void> {
    if (showSkeleton) this.loading.set(true);
    try {
      const [tasks, projects] = await Promise.all([
        firstValueFrom(this.tasksService.mine(0)),
        firstValueFrom(this.tasksService.projects()),
      ]);
      this.justCompleted.clear();
      this.tasks.set(tasks);
      this.allProjects.set(projects);
      this.error.set(null);
    } catch (err) {
      this.error.set(apiErrorMessage(err, 'your tasks'));
    } finally {
      this.loading.set(false);
    }
  }
}

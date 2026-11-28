import { Component, computed, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import {
  IonHeader,
  IonToolbar,
  IonButtons,
  IonBackButton,
  IonContent,
  IonRefresher,
  IonRefresherContent,
  IonList,
  IonSkeletonText,
  RefresherCustomEvent,
  ToastController,
} from '@ionic/angular/standalone';
import { LucideAngularModule } from 'lucide-angular';
import { ProjectsService } from '../../core/projects.service';
import { TasksService } from '../../core/tasks.service';
import { Project, Task } from '../../core/models';
import { TaskRowComponent } from '../../shared/task-row.component';
import { toggleTaskCompleted } from '../../shared/task-toggle';
import { apiErrorMessage } from '../../shared/initials';

/** Reached from the Projects tab (/tabs/projects/:id) or from an account (/tabs/accounts/:accountId/projects/:id). */
@Component({
  selector: 'app-project-detail',
  templateUrl: 'project-detail.page.html',
  styleUrls: ['project-detail.page.scss'],
  imports: [
    RouterLink,
    LucideAngularModule,
    TaskRowComponent,
    IonHeader,
    IonToolbar,
    IonButtons,
    IonBackButton,
    IonContent,
    IonRefresher,
    IonRefresherContent,
    IonList,
    IonSkeletonText,
  ],
})
export class ProjectDetailPage {
  private readonly id: string;
  readonly backHref: string;
  readonly backText: string;

  readonly project = signal<Project | null>(null);
  readonly error = signal<string | null>(null);
  readonly tasks = signal<Task[]>([]);
  readonly tasksLoading = signal(true);
  readonly tasksError = signal<string | null>(null);
  readonly busy = signal(new Set<string>());
  readonly showDone = signal(false);

  readonly openTasks = computed(() => this.tasks().filter((t) => !t.isCompleted));
  readonly doneTasks = computed(() =>
    this.tasks()
      .filter((t) => t.isCompleted)
      .sort((a, b) => (b.completedAt ?? '').localeCompare(a.completedAt ?? '')),
  );

  constructor(
    route: ActivatedRoute,
    private readonly projectsService: ProjectsService,
    private readonly tasksService: TasksService,
    private readonly toasts: ToastController,
  ) {
    this.id = route.snapshot.paramMap.get('id') ?? '';
    const accountId = route.snapshot.paramMap.get('accountId');
    this.backHref = accountId ? `/tabs/accounts/${accountId}` : '/tabs/projects';
    this.backText = accountId ? 'Account' : 'Projects';
    void this.load();
  }

  async refresh(event: RefresherCustomEvent): Promise<void> {
    await this.load();
    await event.target.complete();
  }

  async toggle(task: Task): Promise<void> {
    await toggleTaskCompleted(task, this.tasks, this.busy, this.tasksService, this.toasts);
  }

  private async load(): Promise<void> {
    try {
      const project = await firstValueFrom(this.projectsService.get(this.id));
      this.project.set(project);
      this.error.set(null);
      if (project.inTaskManager) await this.loadTasks();
    } catch (err) {
      this.error.set(apiErrorMessage(err, 'this project'));
    }
  }

  private async loadTasks(): Promise<void> {
    try {
      // Top-level tasks only (the API leaves subtasks out of this list).
      this.tasks.set(await firstValueFrom(this.tasksService.forProject(this.id)));
      this.tasksError.set(null);
    } catch (err) {
      this.tasksError.set(apiErrorMessage(err, 'tasks'));
    } finally {
      this.tasksLoading.set(false);
    }
  }
}

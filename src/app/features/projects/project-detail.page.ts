import { Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import {
  IonContent,
  IonRefresher,
  IonRefresherContent,
  IonList,
  IonSkeletonText,
  IonButton,
  RefresherCustomEvent,
  ToastController,
} from '@ionic/angular/standalone';
import { LucideAngularModule } from 'lucide-angular';
import { Browser } from '@capacitor/browser';
import { DetailHeaderComponent } from '../../shared/detail-header.component';
import { MenuItem, OverlaysService } from '../../core/overlays.service';
import { WEB_APP_URL } from '../../core/record-links';
import { ProjectsService } from '../../core/projects.service';
import { TasksService } from '../../core/tasks.service';
import { Project, Task, TmProject } from '../../core/models';
import { TaskRowComponent } from '../../shared/task-row.component';
import { toggleTaskCompleted } from '../../shared/task-toggle';
import { apiErrorMessage } from '../../shared/initials';
import { SkeletonListComponent } from '../../shared/skeleton-list.component';

/** Reached from Projects (/projects/:id) or from an account (/accounts/:accountId/projects/:id). */
@Component({
  selector: 'app-project-detail',
  templateUrl: 'project-detail.page.html',
  imports: [SkeletonListComponent, 
    RouterLink,
    LucideAngularModule,
    TaskRowComponent,
    DetailHeaderComponent,
    IonContent,
    IonRefresher,
    IonRefresherContent,
    IonList,
    IonSkeletonText,
    IonButton,
  ],
})
export class ProjectDetailPage {
  private readonly id: string;
  readonly backHref: string;

  readonly project = signal<Project | null>(null);
  readonly error = signal<string | null>(null);
  readonly tasks = signal<Task[]>([]);
  readonly tasksLoading = signal(true);
  readonly tasksError = signal<string | null>(null);
  readonly busy = signal(new Set<string>());
  readonly showDone = signal(false);

  readonly menu: MenuItem[] = [
    { label: 'Show completed tasks', handler: () => this.showDone.set(true) },
    { label: 'Open in Manila on the web', handler: () => Browser.open({ url: `${WEB_APP_URL}/projects/${this.id}` }) },
  ];

  private readonly router = inject(Router);
  private readonly overlays = inject(OverlaysService);
  readonly tm = signal<TmProject | null>(null);
  readonly canEdit = computed(() => this.tm()?.permissions.canEdit ?? false);

  /** Open top-level tasks by the project's sections (Asana's list view); unsectioned first. */
  readonly sectionGroups = computed(() => {
    const open = this.openTasks();
    const sections = this.tm()?.sections ?? [];
    const groups = [
      { id: '', name: sections.length ? 'No section' : 'Open tasks', tasks: open.filter((t) => !t.sectionId || !sections.some((s) => s.id === t.sectionId)) },
      ...sections.map((s) => ({ id: s.id, name: s.name, tasks: open.filter((t) => t.sectionId === s.id) })),
    ];
    return groups.filter((g) => g.tasks.length || (g.id && this.canEdit()) || (!g.id && !sections.length));
  });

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
    this.backHref = accountId ? `/accounts/${accountId}` : '/projects';
    void this.load();
  }

  async refresh(event: RefresherCustomEvent): Promise<void> {
    await this.load();
    await event.target.complete();
  }

  openTask(task: Task): void {
    void this.router.navigate(['/tasks', task.id]);
  }

  async addTask(sectionId = ''): Promise<void> {
    if (await this.overlays.addTask({ projectId: this.id, sectionId })) await this.loadTasks();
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
      const [tasks, tm] = await Promise.all([
        firstValueFrom(this.tasksService.forProject(this.id)),
        firstValueFrom(this.tasksService.project(this.id)).catch(() => null),
      ]);
      this.tasks.set(tasks);
      this.tm.set(tm);
      this.tasksError.set(null);
    } catch (err) {
      this.tasksError.set(apiErrorMessage(err, 'tasks'));
    } finally {
      this.tasksLoading.set(false);
    }
  }
}

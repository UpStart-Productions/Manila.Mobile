import { Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { toSignal } from '@angular/core/rxjs-interop';
import { safeInAppReturn } from '../../core/nav';
import { firstValueFrom } from 'rxjs';
import {
  IonContent,
  IonRefresher,
  IonRefresherContent,
  IonSkeletonText,
  IonHeader,
  IonToolbar,
  IonTitle,
  IonList,
  IonItem,
  IonLabel,
  RefresherCustomEvent,
  ViewWillEnter,
} from '@ionic/angular/standalone';
import { LucideAngularModule } from 'lucide-angular';
import { DetailHeaderComponent } from '../../shared/detail-header.component';
import { MenuItem, OverlaysService } from '../../core/overlays.service';
import { ProjectsService } from '../../core/projects.service';
import { ArtifactsService } from '../../core/artifacts.service';
import { TasksService, dueOnDateKey, htmlToText } from '../../core/tasks.service';
import { Project, ProjectArtifact, ProjectTeamMember, Task, TmProject } from '../../core/models';
import { apiErrorMessage, bandColor, initials, personColor } from '../../shared/initials';
import { ProjectIconComponent } from '../../shared/project-icon.component';
import { SkeletonListComponent } from '../../shared/skeleton-list.component';
import { TaskRowComponent } from '../../shared/task-row.component';
import { toggleTaskCompleted } from '../../shared/task-toggle';
import { ToastController } from '@ionic/angular/standalone';
import { resolveAssetUrl } from '../../core/asset-url.util';
import { PickerService } from '../../shared/sheets/picker.service';

const OPEN_TASK_PREVIEW = 5;

/** Project overview (web project page): client, people, files, links, notes, open tasks preview. */
@Component({
  selector: 'app-project-detail',
  templateUrl: 'project-detail.page.html',
  imports: [
    ProjectIconComponent,
    RouterLink,
    LucideAngularModule,
    TaskRowComponent,
    DetailHeaderComponent,
    IonContent,
    IonRefresher,
    IonRefresherContent,
    IonSkeletonText,
    IonHeader,
    IonToolbar,
    IonTitle,
    IonList,
    IonItem,
    IonLabel,
    SkeletonListComponent,
  ],
  styles: [
    `
      /* Icon + title row (project overview hero). */
      .manila-hero-head {
        display: flex;
        align-items: flex-start;
        gap: var(--space-3);
      }
      .manila-hero-head__text {
        flex: 1;
        min-width: 0;
      }
      .manila-hero-head__text h1 {
        margin: 0 0 var(--space-1);
      }
      .project-description,
      .project-note-body {
        margin-top: var(--space-3);
        white-space: pre-wrap;
      }
    `,
  ],
})
export class ProjectDetailPage implements ViewWillEnter {
  private readonly route = inject(ActivatedRoute);
  private readonly id = this.route.snapshot.paramMap.get('id') ?? '';
  private readonly accountId = this.route.snapshot.paramMap.get('accountId');
  private readonly returnToQuery = toSignal(this.route.queryParamMap.pipe(map((m) => m.get('returnTo'))), {
    initialValue: this.route.snapshot.queryParamMap.get('returnTo'),
  });

  private readonly router = inject(Router);
  private readonly overlays = inject(OverlaysService);
  private readonly picker = inject(PickerService);
  private readonly projectsService = inject(ProjectsService);
  private readonly artifactsService = inject(ArtifactsService);
  private readonly tasksService = inject(TasksService);
  private readonly toasts = inject(ToastController);

  readonly project = signal<Project | null>(null);
  readonly team = signal<ProjectTeamMember[]>([]);
  readonly artifacts = signal<ProjectArtifact[]>([]);
  readonly openTasks = signal<Task[]>([]);
  readonly tm = signal<TmProject | null>(null);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly tasksError = signal<string | null>(null);
  readonly busy = signal(new Set<string>());

  readonly htmlToText = htmlToText;
  readonly initials = initials;
  readonly personColor = personColor;
  readonly assetUrl = resolveAssetUrl;

  readonly band = computed(() => bandColor(this.project()?.color ?? this.tm()?.color));
  readonly canEdit = computed(() => this.tm()?.permissions.canEdit ?? false);

  readonly backHref = computed(() => {
    const fromQuery = safeInAppReturn(this.returnToQuery());
    if (fromQuery) return fromQuery;
    return this.accountId ? `/tabs/accounts/${this.accountId}` : '/tabs/projects';
  });

  readonly tasksBoardHref = computed(() =>
    this.accountId ? `/tabs/accounts/${this.accountId}/projects/${this.id}/tasks` : `/tabs/projects/${this.id}/tasks`,
  );

  readonly descriptionText = computed(() => {
    const d = this.project()?.description;
    return d ? htmlToText(d) : '';
  });

  readonly files = computed(() => this.artifacts().filter((a) => a.type === 'FILE'));
  readonly links = computed(() => this.artifacts().filter((a) => a.type === 'LINK'));
  readonly notes = computed(() => this.artifacts().filter((a) => a.type === 'NOTE'));

  readonly taskPreview = computed(() =>
    [...this.openTasks()]
      .filter((t) => !t.isCompleted)
      .sort((a, b) => (dueOnDateKey(a.dueOn) ?? '9999').localeCompare(dueOnDateKey(b.dueOn) ?? '9999'))
      .slice(0, OPEN_TASK_PREVIEW),
  );

  readonly openTaskCount = computed(() => this.openTasks().filter((t) => !t.isCompleted).length);

  readonly menu = computed<MenuItem[]>(() => {
    const items: MenuItem[] = [];
    if (this.project()?.inTaskManager) {
      items.push({ label: 'Task board', icon: 'layout-list', handler: () => void this.router.navigateByUrl(this.tasksBoardHref()) });
    }
    if (this.canEdit()) {
      items.push({ label: 'Add task', icon: 'plus', handler: () => this.addTask() });
    }
    return items;
  });

  ionViewWillEnter(): void {
    void this.load(this.project() === null);
  }

  async refresh(event: RefresherCustomEvent): Promise<void> {
    await this.load(false);
    await event.target.complete();
  }

  contactName(c: { firstName: string; lastName: string }): string {
    return [c.firstName, c.lastName].filter(Boolean).join(' ').trim() || 'Contact';
  }

  contactMeta(...parts: (string | null | undefined)[]): string {
    return parts.filter((v): v is string => typeof v === 'string' && !!v).join(' · ') || 'Contact';
  }

  fileHref(a: ProjectArtifact): string | null {
    if (!a.fileUrl) return null;
    return resolveAssetUrl(`/api/uploads/${a.fileUrl}`) ?? null;
  }

  showTeam(): void {
    void this.picker.pick({
      title: 'People on this project',
      options: this.team().map((m) => ({
        id: m.id,
        label: m.name,
        sub: m.isLead ? 'Lead' : m.email,
        person: true,
        avatarUrl: m.avatarUrl,
        tag: m.isGuest ? 'Guest' : m.isLead ? 'Lead' : null,
      })),
    });
  }

  openTask(task: Task): void {
    void this.router.navigate(['/tabs/tasks', task.id], {
      queryParams: { returnTo: this.router.url.split('?')[0] },
    });
  }

  async toggle(task: Task): Promise<void> {
    await toggleTaskCompleted(task, this.openTasks, this.busy, this.tasksService, this.toasts);
  }

  async addTask(): Promise<void> {
    if (await this.overlays.addTask({ projectId: this.id })) await this.loadOpenTasks();
  }

  private async load(showSkeleton: boolean): Promise<void> {
    if (showSkeleton) this.loading.set(true);
    try {
      const project = await firstValueFrom(this.projectsService.get(this.id));
      this.project.set(project);
      this.error.set(null);
      const [team, artifacts] = await Promise.all([
        firstValueFrom(this.projectsService.team(this.id)).catch(() => [] as ProjectTeamMember[]),
        firstValueFrom(this.artifactsService.forProject(this.id)).catch(() => [] as ProjectArtifact[]),
      ]);
      this.team.set(team);
      this.artifacts.set(artifacts);
      if (project.inTaskManager) {
        await this.loadOpenTasks();
        const tm = await firstValueFrom(this.tasksService.project(this.id)).catch(() => null);
        this.tm.set(tm);
      } else {
        this.openTasks.set([]);
        this.tm.set(null);
      }
    } catch (err) {
      this.error.set(apiErrorMessage(err, 'this project'));
    } finally {
      this.loading.set(false);
    }
  }

  private async loadOpenTasks(): Promise<void> {
    try {
      const tasks = await firstValueFrom(this.tasksService.forProject(this.id, 'incomplete'));
      this.openTasks.set(tasks);
      this.tasksError.set(null);
    } catch (err) {
      this.tasksError.set(apiErrorMessage(err, 'tasks'));
    }
  }
}
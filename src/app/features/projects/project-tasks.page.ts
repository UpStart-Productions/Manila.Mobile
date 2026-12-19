import { Component, ElementRef, ViewChild, computed, effect, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { toSignal } from '@angular/core/rxjs-interop';
import { safeInAppReturn } from '../../core/nav';
import { Observable, firstValueFrom } from 'rxjs';
import {
  IonContent,
  IonRefresher,
  IonRefresherContent,
  IonSkeletonText,
  IonSearchbar,
  IonHeader,
  IonToolbar,
  IonTitle,
  AlertController,
  RefresherCustomEvent,
  ToastController,
  ViewWillEnter,
} from '@ionic/angular/standalone';
import { LucideAngularModule } from 'lucide-angular';
import { DetailHeaderComponent } from '../../shared/detail-header.component';
import { MenuItem, OverlaysService } from '../../core/overlays.service';
import { ProjectsService } from '../../core/projects.service';
import { TasksService } from '../../core/tasks.service';
import { Project, Task, TmProject } from '../../core/models';
import { TaskRowComponent } from '../../shared/task-row.component';
import { toggleTaskCompleted } from '../../shared/task-toggle';
import { apiErrorMessage, bandColor } from '../../shared/initials';
import { AuthService } from '../../core/auth.service';
import { SkeletonListComponent } from '../../shared/skeleton-list.component';
import { AvatarStackComponent } from '../../shared/avatar-stack.component';
import { PickerService } from '../../shared/sheets/picker.service';
import { loadBoardPrefs, saveBoardPrefs } from '../../core/board-prefs';
import { SearchContextService } from '../../core/search-context.service';

/** Task board for a project (sections, filters). Overview is project-detail.page. */
@Component({
  selector: 'app-project-tasks',
  templateUrl: 'project-tasks.page.html',
  imports: [SkeletonListComponent, 
    RouterLink,
    LucideAngularModule,
    TaskRowComponent,
    DetailHeaderComponent,
    IonContent,
    IonRefresher,
    IonRefresherContent,
    IonSkeletonText,
    IonSearchbar,
    IonHeader,
    IonToolbar,
    IonTitle,
    AvatarStackComponent,
  ],
})
export class ProjectTasksPage implements ViewWillEnter {
  private readonly route = inject(ActivatedRoute);
  private readonly id = this.route.snapshot.paramMap.get('id') ?? '';
  private readonly accountId = this.route.snapshot.paramMap.get('accountId');
  private readonly returnToQuery = toSignal(this.route.queryParamMap.pipe(map((m) => m.get('returnTo'))), {
    initialValue: this.route.snapshot.queryParamMap.get('returnTo'),
  });
  private readonly projectHref = computed(() =>
    this.accountId ? `/tabs/accounts/${this.accountId}/projects/${this.id}` : `/tabs/projects/${this.id}`,
  );

  readonly backHref = computed(() => {
    const fromQuery = safeInAppReturn(this.returnToQuery());
    if (fromQuery) return fromQuery;
    return this.projectHref();
  });

  readonly project = signal<Project | null>(null);
  readonly error = signal<string | null>(null);
  readonly tasks = signal<Task[]>([]);
  readonly tasksLoading = signal(true);
  readonly tasksError = signal<string | null>(null);
  readonly busy = signal(new Set<string>());
  // View settings, restored from and saved to this phone per board (core/board-prefs.ts).
  readonly showDone = signal(false);
  readonly hideEmpty = signal(false);
  readonly view = signal<'all' | 'mine' | 'unassigned'>('all');
  readonly collapsed = signal(new Set<string>());
  readonly doneId = '__done';

  private readonly router = inject(Router);
  private readonly overlays = inject(OverlaysService);
  private readonly auth = inject(AuthService);
  private readonly alerts = inject(AlertController);
  private readonly picker = inject(PickerService);
  readonly tm = signal<TmProject | null>(null);
  readonly canEdit = computed(() => this.tm()?.permissions.canEdit ?? false);
  readonly band = computed(() => bandColor(this.project()?.color ?? this.tm()?.color));

  readonly menu = computed<MenuItem[]>(() => [
    ...(this.canEdit()
      ? [
          { label: 'Add task', icon: 'plus', handler: () => this.addTask() },
          { label: 'Add section', icon: 'list-plus', handler: () => this.addSection() },
        ]
      : []),
    { label: 'View settings', icon: 'sliders-horizontal', group: 'view', handler: () => this.openViewSettings() },
  ]);

  /** People on this board, shown as avatars top right. */
  readonly members = computed(() => this.tm()?.members ?? []);

  readonly viewLabel = computed(() => ({ all: 'All tasks', mine: 'My tasks', unassigned: 'Unassigned' })[this.view()]);

  /** Tasks in the chosen view (all, mine, unassigned). */
  private readonly visible = computed(() => {
    const me = this.auth.currentUser()?.id;
    const v = this.view();
    return this.tasks().filter((t) => (v === 'mine' ? t.assignee?.id === me : v === 'unassigned' ? !t.assignee : true));
  });

  /** Open tasks by section (Asana's list), unsectioned first, then Completed when shown. */
  // Search within this project (the header's search button, via SearchContextService).
  readonly searching = signal(false);
  readonly query = signal('');
  @ViewChild('boardSearch') private boardSearch?: ElementRef<HTMLElement>;
  @ViewChild(IonContent) private content?: IonContent;
  private readonly searchContext = inject(SearchContextService);
  private releaseSearch?: () => void;

  readonly groups = computed(() => {
    const sections = this.tm()?.sections ?? [];
    const q = this.query().trim().toLowerCase();
    if (q) {
      // Searching: every matching task, open or done, under its section; empty sections hidden.
      const hits = this.visible().filter((t) => t.name.toLowerCase().includes(q));
      const open = hits.filter((t) => !t.isCompleted);
      return [
        { id: '', name: sections.length ? '(no section)' : 'Tasks', tasks: open.filter((t) => !t.sectionId || !sections.some((s) => s.id === t.sectionId)) },
        ...sections.map((s) => ({ id: s.id, name: s.name, tasks: open.filter((t) => t.sectionId === s.id) })),
        { id: this.doneId, name: 'Completed', tasks: hits.filter((t) => t.isCompleted) },
      ].filter((g) => g.tasks.length);
    }
    const open = this.visible().filter((t) => !t.isCompleted);
    const groups = [
      { id: '', name: sections.length ? '(no section)' : 'Tasks', tasks: open.filter((t) => !t.sectionId || !sections.some((s) => s.id === t.sectionId)) },
      ...sections.map((s) => ({ id: s.id, name: s.name, tasks: open.filter((t) => t.sectionId === s.id) })),
    ].filter((g) => g.tasks.length || (!this.hideEmpty() && (g.id || !sections.length)));
    if (this.showDone()) {
      const done = this.visible()
        .filter((t) => t.isCompleted)
        .sort((a, b) => (b.completedAt ?? '').localeCompare(a.completedAt ?? ''));
      if (done.length) groups.push({ id: this.doneId, name: 'Completed', tasks: done });
    }
    return groups;
  });

  constructor(
    route: ActivatedRoute,
    private readonly projectsService: ProjectsService,
    private readonly tasksService: TasksService,
    private readonly toasts: ToastController,
  ) {
    const prefs = loadBoardPrefs(this.id);
    this.view.set(prefs.view);
    this.showDone.set(prefs.showDone);
    this.hideEmpty.set(prefs.hideEmpty);
    this.collapsed.set(new Set(prefs.collapsed));
    effect(() =>
      saveBoardPrefs(this.id, {
        view: this.view(),
        showDone: this.showDone(),
        hideEmpty: this.hideEmpty(),
        collapsed: [...this.collapsed()],
      }),
    );
    void this.load();
  }

  async refresh(event: RefresherCustomEvent): Promise<void> {
    await this.load();
    await event.target.complete();
  }

  openTask(task: Task): void {
    const board = this.router.url.split('?')[0];
    const upstream = safeInAppReturn(this.route.snapshot.queryParamMap.get('returnTo'));
    void this.router.navigate(
      ['/tabs/tasks', task.id],
      upstream ? { queryParams: { returnTo: board, via: upstream } } : { queryParams: { returnTo: board } },
    );
  }

  ionViewWillEnter(): void {
    this.releaseSearch = this.searchContext.use({ start: () => this.startSearch() });
    // Ionic keeps this board cached when you drill into a task; refresh so assignee and other edits show up.
    if (this.project()?.inTaskManager && !this.tasksLoading()) {
      void this.loadTasks();
    }
  }

  ionViewWillLeave(): void {
    this.releaseSearch?.();
  }

  /** Runs inside the search button's tap: open the field and focus it so the keyboard comes up. */
  startSearch(): void {
    const box = this.boardSearch?.nativeElement;
    if (!box) {
      void this.overlays.openSearch();
      return;
    }
    box.classList.add('is-open');
    box.querySelector('input')?.focus({ preventScroll: true });
    this.searching.set(true);
    void this.content?.scrollToTop(200);
  }

  stopSearch(): void {
    this.query.set('');
    this.searching.set(false);
    (this.boardSearch?.nativeElement.querySelector('input') as HTMLInputElement | null)?.blur();
  }

  searchEverywhere(): void {
    const q = this.query().trim();
    this.stopSearch();
    void this.overlays.openSearch(q);
  }

  toggleGroup(id: string): void {
    this.collapsed.update((set) => {
      const next = new Set(set);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  sectionMenu(group: { id: string; name: string }): void {
    void this.overlays.openMenu([
      { label: 'Add task to this section', icon: 'plus', handler: () => this.addTask(group.id) },
      ...(group.id ? [{ label: 'Rename section', icon: 'pencil', handler: () => this.renameSection(group.id, group.name) }] : []),
    ]);
  }

  /** Who is on this board (read only for now; adding people happens on the web). */
  showMembers(): void {
    void this.picker.pick({
      title: 'Members',
      options: this.members().map((m) => ({ id: m.id, label: m.name, sub: m.email, person: true, avatarUrl: m.avatarUrl, tag: m.isGuest ? 'Guest' : null })),
    });
  }

  openViewSettings(): void {
    void this.overlays.openMenu(
      [
        { label: 'Show completed tasks', icon: 'circle-check', group: 'Show', toggle: { value: this.showDone(), change: (on) => this.showDone.set(on) } },
        { label: 'Hide empty sections', icon: 'eye-off', group: 'Show', toggle: { value: this.hideEmpty(), change: (on) => this.hideEmpty.set(on) } },
        { label: 'Tasks', icon: 'user-round', group: 'Filter', value: this.viewLabel(), chevron: true, handler: () => this.openViewPicker() },
      ],
      {
        title: 'Manage view',
        subtitle: 'List',
        groupLabels: true,
        action: {
          label: 'Reset',
          handler: () => {
            this.showDone.set(false);
            this.hideEmpty.set(false);
            this.view.set('all');
          },
        },
      },
    );
  }

  openViewPicker(): void {
    const pick = (v: 'all' | 'mine' | 'unassigned') => () => this.view.set(v);
    void this.overlays.openMenu([
      { label: 'All tasks', icon: 'list-checks', selected: this.view() === 'all', handler: pick('all') },
      { label: 'My tasks', icon: 'user-round', selected: this.view() === 'mine', handler: pick('mine') },
      { label: 'Unassigned', icon: 'circle-dashed', selected: this.view() === 'unassigned', handler: pick('unassigned') },
    ]);
  }

  async addSection(): Promise<void> {
    const name = await this.askName('Add section', '');
    if (!name) return;
    await this.saveSection(this.tasksService.addSection(this.id, name), 'That section did not save.');
  }

  async renameSection(id: string, current: string): Promise<void> {
    const name = await this.askName('Rename section', current);
    if (!name || name === current) return;
    await this.saveSection(this.tasksService.renameSection(id, name), 'That section was not renamed.');
  }

  private async askName(header: string, value: string): Promise<string | null> {
    const alert = await this.alerts.create({
      header,
      inputs: [{ name: 'name', value, placeholder: 'Section name', attributes: { autocapitalize: 'sentences' } }],
      buttons: [{ text: 'Cancel', role: 'cancel' }, { text: 'Save', role: 'confirm' }],
    });
    await alert.present();
    const { data, role } = await alert.onDidDismiss<{ values: { name: string } }>();
    return role === 'confirm' ? (data?.values.name ?? '').trim() || null : null;
  }

  private async saveSection(call: Observable<unknown>, failMessage: string): Promise<void> {
    try {
      await firstValueFrom(call);
      await this.loadTasks();
    } catch {
      const t = await this.toasts.create({ message: failMessage, duration: 2000, position: 'top', color: 'danger' });
      await t.present();
    }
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

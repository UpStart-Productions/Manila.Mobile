import { Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import {
  IonContent,
  IonRefresher,
  IonRefresherContent,
  IonList,
  RefresherCustomEvent,
  ToastController,
  ViewWillEnter,
} from '@ionic/angular/standalone';
import { LucideAngularModule } from 'lucide-angular';
import { MainHeaderComponent } from '../../shared/main-header.component';
import { TaskRowComponent } from '../../shared/task-row.component';
import { toggleTaskCompleted } from '../../shared/task-toggle';
import { pickProject } from '../../shared/project-picker';
import { PickerService } from '../../shared/sheets/picker.service';
import { AuthService } from '../../core/auth.service';
import { OverlaysService } from '../../core/overlays.service';
import { TasksService, dueBucket } from '../../core/tasks.service';
import { TimerService } from '../../core/timer.service';
import { ProjectsService } from '../../core/projects.service';
import { ApiService } from '../../core/api.service';
import { Task } from '../../core/models';
import { formatElapsed } from '../../core/time-entries.service';

/** Home: search, the running timer, what's due, the unfiled inbox and quick adds. */
@Component({
  selector: 'app-home',
  templateUrl: 'home.page.html',
  styleUrls: ['home.page.scss'],
  imports: [RouterLink, LucideAngularModule, MainHeaderComponent, TaskRowComponent, IonContent, IonRefresher, IonRefresherContent, IonList],
})
export class HomePage implements ViewWillEnter {
  private readonly auth = inject(AuthService);
  readonly overlays = inject(OverlaysService);
  readonly timer = inject(TimerService);
  private readonly tasksService = inject(TasksService);
  private readonly projects = inject(ProjectsService);
  private readonly api = inject(ApiService);
  private readonly picker = inject(PickerService);
  private readonly toasts = inject(ToastController);
  private readonly router = inject(Router);

  readonly tasks = signal<Task[]>([]);
  readonly busy = signal(new Set<string>());
  readonly tasksLoaded = signal(false);
  readonly inboxCount = signal<number | null>(null);

  readonly greeting = computed(() => {
    const h = new Date().getHours();
    const part = h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
    const name = this.auth.currentUser()?.firstName;
    return name ? `${part}, ${name}` : part;
  });

  readonly dateLine = new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });

  /** Overdue and due today, open only (plus any ticked off during this visit). */
  readonly dueNow = computed(() =>
    this.tasks().filter((t) => ['overdue', 'today'].includes(dueBucket(t)) && (!t.isCompleted || this.justDone.has(t.id))),
  );
  readonly overdueCount = computed(() => this.tasks().filter((t) => !t.isCompleted && dueBucket(t) === 'overdue').length);
  readonly weekCount = computed(() => this.tasks().filter((t) => !t.isCompleted && dueBucket(t) === 'upcoming').length);

  readonly elapsed = computed(() => {
    const r = this.timer.running();
    return r ? formatElapsed(r.startedAt, this.timer.now()) : '';
  });

  private readonly justDone = new Set<string>();

  ionViewWillEnter(): void {
    void this.load();
  }

  async refresh(event: RefresherCustomEvent): Promise<void> {
    await this.load();
    await event.target.complete();
  }

  async toggle(task: Task): Promise<void> {
    if (!task.isCompleted) this.justDone.add(task.id);
    await toggleTaskCompleted(task, this.tasks, this.busy, this.tasksService, this.toasts);
  }

  async startTimer(): Promise<void> {
    try {
      const list = await firstValueFrom(this.projects.list());
      const project = await pickProject(this.picker, list);
      if (!project) return;
      await this.timer.start(project.id);
    } catch (err) {
      await this.toast((err as { error?: { message?: string } })?.error?.message ?? 'The timer did not start.');
    }
  }

  async stopTimer(): Promise<void> {
    try {
      await this.timer.stop();
      await this.toast('Timer stopped and saved.');
    } catch {
      await this.toast('The timer did not stop. Try again.');
    }
  }

  openTask(task: Task): void {
    void this.router.navigate(['/tabs/tasks', task.id]);
  }

  async addTask(): Promise<void> {
    if (await this.overlays.addTask()) await this.load();
  }

  snapReceipt(): void {
    void this.router.navigate(['/tabs/expenses/new'], { queryParams: { camera: 1 } });
  }

  private async load(): Promise<void> {
    await Promise.all([
      this.timer.refresh().catch(() => undefined),
      firstValueFrom(this.tasksService.mine(0))
        .then((t) => {
          this.justDone.clear();
          this.tasks.set(t);
        })
        .catch(() => undefined)
        .finally(() => this.tasksLoaded.set(true)),
      firstValueFrom(this.api.get<{ count: number }>('/communications/unfiled/count'))
        .then((r) => this.inboxCount.set(r.count))
        .catch(() => this.inboxCount.set(null)),
    ]);
  }

  private async toast(message: string): Promise<void> {
    const t = await this.toasts.create({ message, duration: 2200, position: 'top' });
    await t.present();
  }
}

import { Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import {
  IonContent,
  IonFooter,
  IonTextarea,
  IonModal,
  IonDatetime,
  IonList,
  ActionSheetController,
  AlertController,
  NavController,
  ToastController,
  ViewWillEnter,
} from '@ionic/angular/standalone';
import { Browser } from '@capacitor/browser';
import { LucideAngularModule } from 'lucide-angular';
import { DetailHeaderComponent } from '../../shared/detail-header.component';
import { TaskRowComponent } from '../../shared/task-row.component';
import { toggleTaskCompleted } from '../../shared/task-toggle';
import { MenuItem } from '../../core/overlays.service';
import { TasksService, dueBucket, dueLabel, htmlToText, textToHtml } from '../../core/tasks.service';
import { AuthService } from '../../core/auth.service';
import { Person, Task, TaskDetail } from '../../core/models';
import { WEB_APP_URL } from '../../core/record-links';
import { resolveAssetUrl } from '../../core/asset-url.util';
import { apiErrorMessage, initials } from '../../shared/initials';

/** One task, Asana style: complete, rename, assign, date, describe, subtasks and comments. */
@Component({
  selector: 'app-task-detail',
  templateUrl: 'task-detail.page.html',
  styleUrls: ['task-detail.page.scss'],
  imports: [
    FormsModule,
    RouterLink,
    LucideAngularModule,
    DetailHeaderComponent,
    TaskRowComponent,
    IonContent,
    IonFooter,
    IonTextarea,
    IonModal,
    IonDatetime,
    IonList,
  ],
})
export class TaskDetailPage implements ViewWillEnter {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly tasksService = inject(TasksService);
  private readonly auth = inject(AuthService);
  private readonly sheets = inject(ActionSheetController);
  private readonly alerts = inject(AlertController);
  private readonly nav = inject(NavController);
  private readonly toasts = inject(ToastController);

  readonly initials = initials;
  readonly resolveAssetUrl = resolveAssetUrl;
  readonly id = signal(this.route.snapshot.paramMap.get('id') ?? '');
  readonly task = signal<TaskDetail | null>(null);
  readonly error = signal<string | null>(null);
  readonly subtasks = signal<Task[]>([]);
  readonly busy = signal(new Set<string>());
  readonly completing = signal(false);
  readonly sendingComment = signal(false);
  readonly dateOpen = signal(false);

  name = '';
  description = '';
  editingDescription = false;
  newSubtask = '';
  comment = '';
  dueDraft = '';

  readonly canEdit = computed(() => this.task()?.permissions.canEdit ?? false);
  readonly canComment = computed(() => this.task()?.permissions.canComment ?? false);
  readonly backHref = computed(() => {
    const t = this.task();
    return t?.parentTaskId ? `/tasks/${t.parentTaskId}` : '/tabs/tasks';
  });
  readonly dueText = computed(() => {
    const t = this.task();
    return t?.dueOn ? dueLabel(t) : null;
  });
  readonly dueOverdue = computed(() => {
    const t = this.task();
    return !!t && !t.isCompleted && dueBucket(t) === 'overdue';
  });
  readonly comments = computed(() => (this.task()?.comments ?? []).filter((c) => c.kind === 'COMMENT'));
  readonly activity = computed(() => (this.task()?.comments ?? []).filter((c) => c.kind !== 'COMMENT'));

  readonly menu = computed<MenuItem[]>(() => {
    const items: MenuItem[] = [{ label: 'Open in Manila on the web', handler: () => this.openWeb() }];
    if (this.canEdit()) items.push({ label: 'Delete task', role: 'destructive', handler: () => this.confirmDelete() });
    return items;
  });

  ionViewWillEnter(): void {
    const id = this.route.snapshot.paramMap.get('id') ?? '';
    this.id.set(id);
    void this.load();
  }

  // ── Completion and fields ─────────────────────────────────────────────

  async toggleComplete(): Promise<void> {
    const t = this.task();
    if (!t || this.completing()) return;
    this.completing.set(true);
    const next = !t.isCompleted;
    this.task.set({ ...t, isCompleted: next });
    try {
      await firstValueFrom(this.tasksService.update(t.id, { isCompleted: next }));
    } catch {
      this.task.set({ ...t });
      await this.toast('That did not save. Try again.');
    } finally {
      this.completing.set(false);
    }
  }

  async saveName(): Promise<void> {
    const t = this.task();
    const name = this.name.trim();
    if (!t || !name || name === t.name) {
      if (t) this.name = t.name;
      return;
    }
    await this.patch({ name });
  }

  startDescription(): void {
    if (!this.canEdit()) return;
    this.editingDescription = true;
  }

  async saveDescription(): Promise<void> {
    this.editingDescription = false;
    const t = this.task();
    if (!t) return;
    const text = this.description.trim();
    if (text === htmlToText(t.description)) return;
    await this.patch({ description: text ? textToHtml(text) : null });
  }

  async pickAssignee(): Promise<void> {
    const t = this.task();
    if (!t || !this.canEdit()) return;
    let people: Person[] = [];
    try {
      people = await firstValueFrom(this.tasksService.people(t.projectId));
    } catch {
      /* fall back to just me */
    }
    const me = this.auth.currentUser();
    if (me && !people.some((p) => p.id === me.id)) people = [{ id: me.id, name: me.name, avatarUrl: me.avatarUrl }, ...people];
    const sheet = await this.sheets.create({
      header: 'Assign to',
      buttons: [
        ...people.map((p) => ({
          text: p.id === me?.id ? `${p.name} (me)` : p.name,
          handler: () => void this.patch({ assigneeId: p.id }, { assignee: p }),
        })),
        ...(t.assignee ? [{ text: 'Unassigned', handler: () => void this.patch({ assigneeId: null }, { assignee: null }) }] : []),
        { text: 'Cancel', role: 'cancel' },
      ],
    });
    await sheet.present();
  }

  openDate(): void {
    if (!this.canEdit()) return;
    this.dueDraft = this.task()?.dueOn ?? new Date().toISOString().slice(0, 10);
    this.dateOpen.set(true);
  }

  async setDue(value: string | null): Promise<void> {
    this.dateOpen.set(false);
    const dueOn = value ? value.slice(0, 10) : null;
    if (dueOn === (this.task()?.dueOn ?? null)) return;
    await this.patch({ dueOn }, { dueOn });
  }

  // ── Subtasks ──────────────────────────────────────────────────────────

  async addSubtask(): Promise<void> {
    const t = this.task();
    const name = this.newSubtask.trim();
    if (!t || !name) return;
    this.newSubtask = '';
    try {
      const created = await firstValueFrom(this.tasksService.create({ projectId: t.projectId, parentTaskId: t.id, name }));
      this.subtasks.update((list) => [...list, created]);
    } catch (err) {
      this.newSubtask = name;
      await this.toast(apiErrorMessage(err, 'the subtask').replace('load', 'add'));
    }
  }

  async toggleSubtask(sub: Task): Promise<void> {
    await toggleTaskCompleted(sub, this.subtasks, this.busy, this.tasksService, this.toasts);
  }

  openTask(sub: Task): void {
    void this.router.navigate(['/tasks', sub.id]);
  }

  // ── Comments ──────────────────────────────────────────────────────────

  async sendComment(): Promise<void> {
    const t = this.task();
    const text = this.comment.trim();
    if (!t || !text || this.sendingComment()) return;
    this.sendingComment.set(true);
    try {
      const c = await firstValueFrom(this.tasksService.addComment(t.id, textToHtml(text)));
      this.comment = '';
      this.task.set({ ...t, comments: [...t.comments, c] });
    } catch {
      await this.toast('Your comment did not post. Try again.');
    } finally {
      this.sendingComment.set(false);
    }
  }

  // ── Other ─────────────────────────────────────────────────────────────

  openAttachment(url: string | null): void {
    const full = resolveAssetUrl(url);
    if (full) void Browser.open({ url: full });
  }

  openWeb(): void {
    const t = this.task();
    if (t) void Browser.open({ url: `${WEB_APP_URL}/tasks/projects/${t.projectId}?task=${t.id}` });
  }

  when(iso: string): string {
    const d = new Date(iso);
    const mins = Math.round((Date.now() - d.getTime()) / 60000);
    if (mins < 1) return 'just now';
    if (mins < 60) return `${mins} min ago`;
    if (mins < 60 * 24) return `${Math.round(mins / 60)} h ago`;
    return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  }

  private async confirmDelete(): Promise<void> {
    const t = this.task();
    if (!t) return;
    const alert = await this.alerts.create({
      header: 'Delete this task?',
      message: t.subtaskCount ? 'Its subtasks are deleted too.' : undefined,
      buttons: [
        { text: 'Cancel', role: 'cancel' },
        {
          text: 'Delete',
          role: 'destructive',
          handler: async () => {
            try {
              await firstValueFrom(this.tasksService.remove(t.id));
              await this.toast('Task deleted.');
              this.nav.navigateBack(this.backHref());
            } catch {
              await this.toast('That task could not be deleted.');
            }
          },
        },
      ],
    });
    await alert.present();
  }

  private async patch(
    body: Parameters<TasksService['update']>[1],
    local: Partial<TaskDetail> = {},
  ): Promise<void> {
    const t = this.task();
    if (!t) return;
    const before = t;
    this.task.set({ ...t, ...body, ...local } as TaskDetail);
    try {
      await firstValueFrom(this.tasksService.update(t.id, body));
    } catch {
      this.task.set(before);
      this.name = before.name;
      await this.toast('That change did not save. Try again.');
    }
  }

  private async load(): Promise<void> {
    try {
      const t = await firstValueFrom(this.tasksService.get(this.id()));
      this.task.set(t);
      this.subtasks.set(t.subtasks);
      this.name = t.name;
      this.description = htmlToText(t.description);
      this.error.set(null);
    } catch (err) {
      this.error.set(apiErrorMessage(err, 'this task'));
    }
  }

  private async toast(message: string): Promise<void> {
    const t = await this.toasts.create({ message, duration: 2200, position: 'top' });
    await t.present();
  }
}

import { Component, ViewChild, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { firstValueFrom, map } from 'rxjs';
import { toSignal } from '@angular/core/rxjs-interop';
import {
  IonContent,
  IonFooter,
  IonTextarea,
  IonList,
  IonButton,
  AlertController,
  ModalController,
  ToastController,
  ViewWillEnter,
} from '@ionic/angular/standalone';
import { Browser } from '@capacitor/browser';
import { LucideAngularModule } from 'lucide-angular';
import { DetailHeaderComponent } from '../../shared/detail-header.component';
import { DescriptionEditorSheet } from './description-editor.sheet';
import { CommentComposerComponent } from '../../shared/rich-text/comment-composer.component';
import { QuickAddTaskService } from '../../shared/quick-add/quick-add-task.service';
import { TaskRowComponent } from '../../shared/task-row.component';
import { toggleTaskCompleted } from '../../shared/task-toggle';
import { TasksService, dueBucket, dueLabel } from '../../core/tasks.service';
import { AuthService } from '../../core/auth.service';
import { Person, Task, TaskDetail, TaskSection } from '../../core/models';
import { resolveAssetUrl } from '../../core/asset-url.util';
import { apiErrorMessage, initials, personColor } from '../../shared/initials';
import { LongPressDirective } from '../../shared/long-press.directive';
import { EmojiPickService } from '../../shared/sheets/emoji-pick.service';
import { keyboardStandIn, releaseStandInWhenFocusMoves } from '../../shared/keyboard';
import { PickerService } from '../../shared/sheets/picker.service';
import { DatePickerService } from '../../shared/sheets/date-picker.service';
import { blurOnClose, keyboardSyncedEnter } from '../../shared/sheets/bottom-sheet';
import { leaveDeleted, safeInAppReturn, withReturnTo } from '../../core/nav';
import { formatBusinessMoment, formatBusinessMomentDay } from '../../core/dates';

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
    CommentComposerComponent,
    IonContent,
    IonFooter,
    IonTextarea,
    IonList,
    IonButton,
    LongPressDirective,
  ],
})
export class TaskDetailPage implements ViewWillEnter {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly tasksService = inject(TasksService);
  private readonly auth = inject(AuthService);
  private readonly picker = inject(PickerService);
  private readonly quickAdd = inject(QuickAddTaskService);
  private readonly alerts = inject(AlertController);
  private readonly toasts = inject(ToastController);
  private readonly modals = inject(ModalController);
  private readonly emojiPick = inject(EmojiPickService);

  readonly initials = initials;
  readonly color = personColor;
  readonly resolveAssetUrl = resolveAssetUrl;
  readonly id = signal(this.route.snapshot.paramMap.get('id') ?? '');
  readonly task = signal<TaskDetail | null>(null);
  readonly error = signal<string | null>(null);
  readonly subtasks = signal<Task[]>([]);
  readonly busy = signal(new Set<string>());
  readonly completing = signal(false);
  readonly sendingComment = signal(false);
  private readonly dates = inject(DatePickerService);

  name = '';
  @ViewChild('composer') private composer?: CommentComposerComponent;

  readonly canEdit = computed(() => this.task()?.permissions.canEdit ?? false);
  readonly canComment = computed(() => this.task()?.permissions.canComment ?? false);
  /** Where to go after back when opened from a project board (see `returnTo` query param). */
  private readonly returnTo = toSignal(this.route.queryParamMap.pipe(map((m) => m.get('returnTo'))), {
    initialValue: this.route.snapshot.queryParamMap.get('returnTo'),
  });
  private readonly via = toSignal(this.route.queryParamMap.pipe(map((m) => m.get('via'))), {
    initialValue: this.route.snapshot.queryParamMap.get('via'),
  });
  readonly backHref = computed(() => {
    const t = this.task();
    return this.backTarget(t?.parentTaskId);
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

  /** Full-screen rich editor (Asana style), saved as the same HTML the web editor stores. */
  async editDescription(): Promise<void> {
    const t = this.task();
    if (!t || !this.canEdit()) return;
    const standIn = keyboardStandIn();
    const modal = await this.modals.create({
      component: DescriptionEditorSheet,
      componentProps: { html: t.description ?? '', projectId: t.projectId },
      keyboardClose: false,
      enterAnimation: keyboardSyncedEnter,
    });
    blurOnClose(modal);
    releaseStandInWhenFocusMoves(standIn);
    await modal.present();
    const { data, role } = await modal.onDidDismiss<string>();
    if (role !== 'save') return;
    const html = isEmptyHtml(data) ? null : data!;
    if (html === (t.description ?? null)) return;
    await this.patch({ description: html });
  }

  async pickSection(): Promise<void> {
    const t = this.task();
    if (!t || !this.canEdit() || t.parentTaskId) return;
    let sections: TaskSection[];
    try {
      const project = await firstValueFrom(this.tasksService.project(t.projectId));
      sections = [...project.sections].sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));
    } catch {
      await this.toast('Sections did not load.');
      return;
    }
    const currentId = t.section?.id ?? null;
    const id = await this.picker.pick({
      title: 'Section',
      options: sections.map((s) => ({ id: s.id, label: s.name })),
      selectedId: currentId,
      none: { label: 'No section' },
    });
    if (id === undefined || id === currentId) return;
    const before = t;
    const picked = id ? sections.find((s) => s.id === id) : null;
    this.task.set({
      ...t,
      sectionId: id,
      section: picked ? { id: picked.id, name: picked.name } : null,
    });
    try {
      await firstValueFrom(this.tasksService.move(t.id, { sectionId: id }));
    } catch {
      this.task.set(before);
      await this.toast('That section did not save. Try again.');
    }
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
    const id = await this.picker.pick({
      title: 'Assignee',
      options: people.map((p) => ({ id: p.id, label: p.id === me?.id ? `${p.name} (me)` : p.name, sub: p.email, person: true, avatarUrl: p.avatarUrl, tag: p.isGuest ? 'Guest' : null })),
      selectedId: t.assignee?.id ?? null,
      none: { label: 'Unassign' },
    });
    if (id === undefined || id === (t.assignee?.id ?? null)) return;
    const person = people.find((p) => p.id === id) ?? null;
    await this.patch({ assigneeId: person?.id ?? null }, { assignee: person });
  }

  async openDate(): Promise<void> {
    if (!this.canEdit()) return;
    const value = await this.dates.pick(this.task()?.dueOn ?? null);
    if (value !== undefined) await this.setDue(value);
  }

  async setDue(value: string | null): Promise<void> {
    const dueOn = value ? value.slice(0, 10) : null;
    if (dueOn === (this.task()?.dueOn ?? null)) return;
    await this.patch({ dueOn }, { dueOn });
  }

  // ── Subtasks ──────────────────────────────────────────────────────────

  /** Bottom sheet for adding subtasks (Asana style); each one shows up here as it's created. */
  async addSubtasks(): Promise<void> {
    const t = this.task();
    if (!t) return;
    void this.quickAdd.open({
      parent: { id: t.id, name: t.name, projectId: t.projectId },
      onCreated: (sub) => this.subtasks.update((list) => [...list, sub]),
    });
  }

  async toggleSubtask(sub: Task): Promise<void> {
    await toggleTaskCompleted(sub, this.subtasks, this.busy, this.tasksService, this.toasts);
  }

  openTask(sub: Task): void {
    const q = this.preservedDrillContext();
    void this.router.navigate(['/tabs/tasks', sub.id], Object.keys(q).length ? { queryParams: q } : {});
  }

  // ── Comments ──────────────────────────────────────────────────────────

  async reactToComment(commentId: string): Promise<void> {
    const emoji = await this.emojiPick.pick();
    if (!emoji) return;
    const t = this.task();
    if (!t) return;
    try {
      const updated = await firstValueFrom(this.tasksService.toggleCommentReaction(commentId, emoji));
      this.task.set({
        ...t,
        comments: t.comments.map((c) => (c.id === commentId ? updated : c)),
      });
    } catch {
      await this.toast('That reaction did not save. Try again.');
    }
  }

  async toggleReaction(commentId: string, emoji: string): Promise<void> {
    const t = this.task();
    if (!t) return;
    try {
      const updated = await firstValueFrom(this.tasksService.toggleCommentReaction(commentId, emoji));
      this.task.set({
        ...t,
        comments: t.comments.map((c) => (c.id === commentId ? updated : c)),
      });
    } catch {
      await this.toast('That reaction did not save. Try again.');
    }
  }

  /** Posts the composer's HTML; @mentioned people are notified by the server, same as on the web. */
  async sendComment(html: string): Promise<void> {
    const t = this.task();
    if (!t || !html || this.sendingComment()) return;
    this.sendingComment.set(true);
    try {
      const c = await firstValueFrom(this.tasksService.addComment(t.id, html));
      this.composer?.clear();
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

  when(iso: string): string {
    const d = new Date(iso);
    const mins = Math.round((Date.now() - d.getTime()) / 60000);
    if (mins < 1) return 'just now';
    if (mins < 60) return `${mins} min ago`;
    if (mins < 60 * 24) return `${Math.round(mins / 60)} h ago`;
    return formatBusinessMoment(d, { month: 'short', day: 'numeric' });
  }

  createdOn(iso: string): string {
    return formatBusinessMomentDay(iso, { month: 'short', day: 'numeric', year: 'numeric' });
  }

  private backTarget(parentTaskId?: string | null): string {
    const board = safeInAppReturn(this.returnTo());
    const upstream = safeInAppReturn(this.via());
    if (parentTaskId) {
      const parent = `/tabs/tasks/${parentTaskId}`;
      return this.backWithContext(parent, board, upstream);
    }
    if (board) return upstream ? withReturnTo(board, upstream) : board;
    return '/tabs/tasks';
  }

  private backWithContext(path: string, board: string | null, upstream: string | null): string {
    const params = new URLSearchParams();
    if (board) params.set('returnTo', board);
    if (upstream) params.set('via', upstream);
    const qs = params.toString();
    return qs ? `${path}?${qs}` : path;
  }

  private preservedDrillContext(): Record<string, string> {
    const q: Record<string, string> = {};
    const board = safeInAppReturn(this.returnTo());
    const upstream = safeInAppReturn(this.via());
    if (board) q['returnTo'] = board;
    if (upstream) q['via'] = upstream;
    return q;
  }

  async confirmDelete(): Promise<void> {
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
              void leaveDeleted(this.router, `/tabs/tasks/${t.id}`, this.backHref());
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

function isEmptyHtml(html: string | null | undefined): boolean {
  return !html || !html.replace(/<(p|br)\s*\/?>|<\/p>/gi, '').replace(/&nbsp;/g, '').trim();
}

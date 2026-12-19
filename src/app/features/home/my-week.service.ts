import { Injectable, computed, inject, signal } from '@angular/core';
import { ToastController } from '@ionic/angular/standalone';
import { firstValueFrom } from 'rxjs';
import { ActivityQueues, ActivityService, QueueRow } from '../../core/activity.service';
import { ApiService } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { BookingsService } from '../../core/bookings.service';
import { invoiceDueFlag, isUnpaidInvoiceStatus } from '../../core/invoice-due.util';
import { Booking, Invoice, Person, Task, Visit, VisitStatus, canUseArea, money, toNumber } from '../../core/models';
import { MoneyService } from '../../core/money.service';
import { StaysService } from '../../core/stays.service';
import { TasksService, dueBucket, taskDueKey } from '../../core/tasks.service';
import { VisitsService } from '../../core/visits.service';
import type { MyWeekNav, MyWeekRow } from './my-week.types';
import {
  addDaysKey,
  dateKey,
  dateOnlyKey,
  daysBetween,
  daysBetweenKeys,
  dueLabelDay,
  longDate,
  longDateOnly,
  relativeTime,
  time12,
  todayKey,
} from './my-week.util';
import { formatBusinessMoment } from '../../core/dates';
import { visitDay, visitTime } from '../visits/visits.util';

const LOOKAHEAD_DAYS = 7;
const OVERDUE_LOOKBACK_DAYS = 7;
const SECTION_SHOWN = 4;
const LAST_VISIT_KEY = 'manila-mobile-last-visit:v1';

const STAY_KIND_LABELS: Record<string, string> = { GUEST: 'Guest stay', OWNER: 'Owner stay', BLOCK: 'Blocked' };

type MyTask = Task & {
  project: NonNullable<Task['project']>;
  createdBy?: Person | null;
  lastComment?: { at: string; author: Person | null } | null;
};

type WeekInvoice = Invoice & { billToName?: string | null; createdBy?: { id: string } | null };

type WeekStay = {
  id: string;
  clientId: string;
  clientName: string;
  kind: 'GUEST' | 'OWNER' | 'BLOCK';
  status: string;
  arrival: string;
  departure: string;
  checkInTime: string;
  checkOutTime: string;
  guestName?: string | null;
  turnoverVisits?: { id: string; status: VisitStatus; teamMember: { name: string } | null }[];
};

type PendingSubmission = {
  id: string;
  formId: string;
  formName: string;
  submitterName: string | null;
  submitterEmail: string | null;
};

function cleanBadge(visits: WeekStay['turnoverVisits']): MyWeekRow['badge'] {
  const live = (visits ?? []).filter((v) => v.status !== 'CANCELLED');
  if (!live.length) return { label: 'No clean', tone: 'warn', hint: 'No turnover service is scheduled after this stay' };
  if (live.every((v) => v.status === 'COMPLETED')) return { label: 'Cleaned', tone: 'success' };
  if (live.some((v) => !v.teamMember)) return { label: 'Clean unassigned', tone: 'danger', hint: 'The turnover service has nobody on it' };
  return {
    label: 'Clean scheduled',
    tone: 'info',
    hint: live
      .map((v) => v.teamMember?.name)
      .filter(Boolean)
      .join(', '),
  };
}

function areaLevel(user: ReturnType<AuthService['currentUser']>, area: string): 'own' | 'all' | null {
  if (!user) return null;
  if (area === 'bookings' && user.modules && !user.modules.includes('bookings')) return null;
  if (area === 'stays' && user.modules && !user.modules.includes('str')) return null;
  if (user.role === 'ADMIN' || user.isSuper) return 'all';
  if (user.role !== 'USER') return null;
  const level = user.permissions?.[area];
  return level === 'own' || level === 'all' ? level : null;
}

function personName(p: Person | null | undefined): string {
  return p?.name?.trim() || 'Someone';
}

/** Rows for the Home My week panel (web dashboard today card). */
@Injectable({ providedIn: 'root' })
export class MyWeekService {
  private readonly auth = inject(AuthService);
  private readonly api = inject(ApiService);
  private readonly tasksApi = inject(TasksService);
  private readonly money = inject(MoneyService);
  private readonly activity = inject(ActivityService);
  private readonly bookingsApi = inject(BookingsService);
  private readonly staysApi = inject(StaysService);
  private readonly visitsApi = inject(VisitsService);
  private readonly toasts = inject(ToastController);

  private readonly tasks = signal<MyTask[]>([]);
  private readonly tasksLoading = signal(true);
  private readonly queues = signal<ActivityQueues | null>(null);
  private readonly queuesLoading = signal(true);
  private readonly invoices = signal<WeekInvoice[]>([]);
  private readonly invoicesLoading = signal(true);
  private readonly bookings = signal<Booking[]>([]);
  private readonly stays = signal<WeekStay[]>([]);
  private readonly visits = signal<Visit[]>([]);
  private readonly submissions = signal<PendingSubmission[]>([]);

  private readonly doneKeys = signal(new Set<string>());
  readonly busyRow = signal<string | null>(null);
  private readonly lastVisit = signal<string | null>(null);

  readonly loading = computed(() => this.tasksLoading() || this.queuesLoading());

  private get today(): string {
    return todayKey();
  }

  private can(area: string): boolean {
    return canUseArea(this.auth.currentUser(), area);
  }

  private isNew(iso: string | null | undefined): boolean {
    const last = this.lastVisit();
    return !!iso && !!last && iso > last;
  }

  /** Call when Home is shown (not on pull-to-refresh): drives "New" on Waiting rows. */
  stampVisit(): void {
    const user = this.auth.currentUser();
    const k = `${LAST_VISIT_KEY}:${user?.id ?? 'anon'}`;
    try {
      this.lastVisit.set(localStorage.getItem(k));
      localStorage.setItem(k, new Date().toISOString());
    } catch {
      this.lastVisit.set(null);
    }
  }

  private readonly openTasks = computed(() => {
    const done = this.doneKeys();
    return this.tasks().filter((t) => !t.isCompleted && !done.has(`task:${t.id}`));
  });

  private readonly nextStepRows = computed(() => this.queues()?.nextStep ?? []);

  private scopedInvoices(): WeekInvoice[] {
    const all = this.invoices();
    const me = this.auth.currentUser()?.id;
    const level = areaLevel(this.auth.currentUser(), 'invoices');
    return level === 'own' && me ? all.filter((i) => i.createdBy?.id === me) : all;
  }

  private invoiceName(i: WeekInvoice): string {
    return i.billToName || i.client?.name || i.displayNumber;
  }

  private balance(i: WeekInvoice): number {
    return Math.max(0, toNumber(i.total) - toNumber(i.amountPaid));
  }

  private dueBadge(dueOn: string | null): MyWeekRow['badge'] | undefined {
    const key = taskDueKey({ dueOn, dueAt: null });
    if (!key) return undefined;
    const due = longDateOnly(key);
    if (key < this.today) {
      const d = daysBetweenKeys(key, this.today);
      return { label: `Overdue ${d}d`, tone: 'danger', hint: `Was due ${due}, ${d} ${d === 1 ? 'day' : 'days'} ago` };
    }
    if (key === this.today) return { label: 'Today', tone: 'warn', hint: 'Due today' };
    return { label: dueLabelDay(key, this.today), tone: 'secondary', hint: `Due ${due}` };
  }

  private taskRow(t: MyTask): MyWeekRow {
    const me = this.auth.currentUser()?.id;
    const from = t.createdBy && t.createdBy.id !== me ? t.createdBy : null;
    const parts: string[] = [];
    if (from) parts.push(`From ${personName(from)}${t.createdAt ? ` · ${relativeTime(t.createdAt)}` : ''}`);
    else parts.push('Task');
    parts.push(t.project?.name ?? 'Project');
    if (t.subtaskCount) parts.push(`${t.completedSubtaskCount} of ${t.subtaskCount} subtasks`);
    if (t.commentCount) {
      const who = t.lastComment?.author && t.lastComment.author.id !== me ? personName(t.lastComment.author) : null;
      parts.push(
        `${t.commentCount} ${t.commentCount === 1 ? 'comment' : 'comments'}${who && t.lastComment ? `, last from ${who} ${relativeTime(t.lastComment.at)}` : ''}`,
      );
    }
    const commentIsNew = !!t.lastComment && t.lastComment.author?.id !== me && this.isNew(t.lastComment.at);
    return {
      key: `task:${t.id}`,
      title: t.name,
      subtitle: parts.join(' · '),
      nav: { kind: 'route', path: ['/tabs/tasks', t.id] },
      icon: 'circle-check-big',
      person: from ?? t.assignee ?? null,
      badge: this.dueBadge(taskDueKey(t)),
      isNew: (!!from && this.isNew(t.createdAt)) || commentIsNew,
      done: async () => {
        await firstValueFrom(this.tasksApi.setCompleted(t.id, true));
      },
    };
  }

  private nextStepRow(r: QueueRow): MyWeekRow {
    const due = dateOnlyKey(r.at);
    const days = due ? daysBetweenKeys(due, this.today) : r.at ? daysBetween(r.at) : 0;
    let nav: MyWeekNav | null = null;
    if (r.leadId) nav = { kind: 'pipeline', leadId: r.leadId };
    else if (r.clientId) nav = { kind: 'route', path: ['/tabs/accounts', r.clientId] };
    return {
      key: `next:${r.refKey}`,
      title: r.title,
      subtitle: `Next step · ${r.clientName || 'Pipeline card'}${r.owner ? ` · ${r.owner}` : ''}`,
      nav,
      icon: 'circle-arrow-right',
      badge: r.overdue
        ? { label: `${days}d`, tone: 'danger', hint: `Overdue by ${days} ${days === 1 ? 'day' : 'days'} (due ${longDateOnly(r.at)})` }
        : r.dueToday
          ? { label: 'Today', tone: 'warn', hint: 'Due today' }
          : due
            ? { label: dueLabelDay(due, this.today), tone: 'secondary', hint: `Due ${longDateOnly(r.at)}` }
            : undefined,
      done:
        r.clientId && !r.leadId
          ? async () => {
              await firstValueFrom(this.activity.completeNextStep(r.clientId!));
            }
          : undefined,
    };
  }

  private bookingRow(b: Booking): MyWeekRow {
    const t = new Date(b.startAt);
    return {
      key: `booking:${b.id}`,
      title: `${b.bookingType?.name ?? 'Booking'} · ${b.guestOrg || b.guestName}`,
      subtitle: `Booking · ${formatBusinessMoment(t, { hour: 'numeric', minute: '2-digit' })} · ${b.guestName}`,
      nav: b.lead ? { kind: 'web', path: `/pipeline/${b.lead.id}` } : { kind: 'route', path: ['/tabs/bookings'] },
      icon: 'calendar',
    };
  }

  private visitRow(v: Visit): MyWeekRow {
    return {
      key: `visit:${v.id}`,
      title: v.clientName,
      subtitle: `${v.visitType.name} · ${dueLabelDay(visitDay(v.startAt, v.timezone), this.today)} ${visitTime(v.startAt, v.timezone)}`,
      nav: { kind: 'route', path: ['/tabs/visits', v.id] },
      icon: 'house',
    };
  }

  private stayRows(day: string): MyWeekRow[] {
    const stays = this.stays().filter((s) => s.status === 'BOOKED' && s.kind !== 'BLOCK');
    const rows: MyWeekRow[] = [];
    for (const s of stays) {
      const who = s.kind === 'GUEST' ? (s.guestName ?? 'Guest') : STAY_KIND_LABELS[s.kind] ?? s.kind;
      if (s.departure === day) {
        rows.push({
          key: `out:${s.id}`,
          title: `Check-out · ${s.clientName}`,
          subtitle: `${who} · out ${time12(s.checkOutTime)}`,
          nav: { kind: 'route', path: ['/tabs/visits/properties', s.clientId] },
          icon: 'log-out',
          badge: cleanBadge(s.turnoverVisits),
        });
      }
      if (s.arrival === day) {
        const flip = stays.some((o) => o.id !== s.id && o.clientId === s.clientId && o.departure === s.arrival);
        rows.push({
          key: `in:${s.id}`,
          title: `Check-in · ${s.clientName}`,
          subtitle: `${who} · in ${time12(s.checkInTime)}`,
          nav: { kind: 'route', path: ['/tabs/visits/properties', s.clientId] },
          icon: 'log-in',
          badge: flip ? { label: 'Same-day turn', tone: 'warn', hint: 'Someone checks out of this property the same day' } : undefined,
        });
      }
    }
    return rows;
  }

  readonly weekOverdue = computed(() => {
    const cutoff = addDaysKey(this.today, -OVERDUE_LOOKBACK_DAYS);
    const tasks = this.openTasks()
      .filter((t) => {
        const key = taskDueKey(t);
        return key && dueBucket(t) === 'overdue' && key >= cutoff;
      })
      .sort((a, b) => (taskDueKey(b) ?? '').localeCompare(taskDueKey(a) ?? ''))
      .map((t) => this.taskRow(t));
    const steps = this.nextStepRows()
      .filter((r) => r.overdue && r.at && daysBetween(r.at) <= OVERDUE_LOOKBACK_DAYS)
      .map((r) => this.nextStepRow(r));
    const done = this.doneKeys();
    return [...tasks, ...steps].filter((r) => !done.has(r.key));
  });

  readonly weekInvoices = computed(() => {
    const all = this.scopedInvoices();
    const rows: MyWeekRow[] = [];
    for (const i of all.filter((x) => x.status === 'DRAFT')) {
      rows.push({
        key: `draft:${i.id}`,
        title: `Draft not sent · ${this.invoiceName(i)}`,
        subtitle: `${money(i.total)} · ${i.displayNumber}`,
        nav: { kind: 'route', path: ['/tabs/invoices', i.id] },
        icon: 'send',
        action: { label: 'Review & send', nav: { kind: 'route', path: ['/tabs/invoices', i.id] }, primary: true },
      });
    }
    const overdue = all
      .filter((x) => x.status === 'SENT' && isUnpaidInvoiceStatus(x.status) && invoiceDueFlag(x.dueDate, x.status) === 'overdue')
      .sort((a, b) => (a.dueDate ?? '').localeCompare(b.dueDate ?? ''));
    for (const i of overdue) {
      const dueKey = dateOnlyKey(i.dueDate);
      const days = dueKey ? daysBetweenKeys(dueKey, this.today) : 0;
      rows.push({
        key: `overdue:${i.id}`,
        title: `Past due · ${this.invoiceName(i)}`,
        subtitle: `${money(this.balance(i))} · ${i.displayNumber}`,
        nav: { kind: 'route', path: ['/tabs/invoices', i.id] },
        icon: 'circle-alert',
        badge: { label: `${days}d`, tone: 'danger', hint: `Due ${longDateOnly(i.dueDate)}` },
      });
    }
    return rows;
  });

  readonly weekToday = computed(() => {
    const now = Date.now();
    const rows: MyWeekRow[] = [...this.stayRows(this.today)];
    for (const b of this.bookings()) {
      const t = new Date(b.startAt);
      if (b.status !== 'CONFIRMED' || dateKey(t) !== this.today || t.getTime() < now - 3_600_000) continue;
      rows.push(this.bookingRow(b));
    }
    rows.push(...this.myVisits().filter((v) => visitDay(v.startAt, v.timezone) === this.today).map((v) => this.visitRow(v)));
    rows.push(
      ...this.openTasks()
        .filter((t) => {
          const bucket = dueBucket(t);
          return bucket === 'today' || bucket === 'none';
        })
        .map((t) => this.taskRow(t)),
    );
    rows.push(...this.nextStepRows().filter((r) => !r.overdue && r.dueToday).map((r) => this.nextStepRow(r)));
    const done = this.doneKeys();
    return rows.filter((r) => !done.has(r.key));
  });

  readonly weekAhead = computed(() => {
    const done = this.doneKeys();
    const days: { day: string; label: string; rows: MyWeekRow[] }[] = [];
    for (let n = 1; n <= LOOKAHEAD_DAYS; n++) {
      const day = addDaysKey(this.today, n);
      const rows: MyWeekRow[] = [...this.stayRows(day)];
      for (const b of this.bookings()) {
        if (b.status === 'CONFIRMED' && dateKey(new Date(b.startAt)) === day) rows.push(this.bookingRow(b));
      }
      rows.push(...this.myVisits().filter((v) => visitDay(v.startAt, v.timezone) === day).map((v) => this.visitRow(v)));
      for (const i of this.scopedInvoices()) {
        if (i.status !== 'SENT' || !isUnpaidInvoiceStatus(i.status) || dateOnlyKey(i.dueDate) !== day) continue;
        rows.push({
          key: `due:${i.id}`,
          title: `Invoice due · ${this.invoiceName(i)}`,
          subtitle: `${money(this.balance(i))} · ${i.displayNumber}`,
          nav: { kind: 'route', path: ['/tabs/invoices', i.id] },
          icon: 'receipt',
        });
      }
      rows.push(...this.openTasks().filter((t) => taskDueKey(t) === day).map((t) => this.taskRow(t)));
      rows.push(
        ...this.nextStepRows()
          .filter((r) => !r.overdue && !r.dueToday && r.at && dateKey(new Date(r.at)) === day)
          .map((r) => this.nextStepRow(r)),
      );
      const shown = rows.filter((r) => !done.has(r.key));
      if (shown.length) days.push({ day, label: dueLabelDay(day, this.today), rows: shown });
    }
    return days;
  });

  readonly weekWaiting = computed(() => {
    const me = this.auth.currentUser()?.id;
    const dated = addDaysKey(this.today, LOOKAHEAD_DAYS);
    const rows: MyWeekRow[] = this.openTasks()
      .filter((t) => {
        const key = taskDueKey(t);
        return t.createdBy && t.createdBy.id !== me && this.isNew(t.createdAt) && !(key && key <= dated);
      })
      .map((t) => this.taskRow(t));
    const subs = this.submissions();
    if (subs.length) {
      const first = subs[0];
      rows.push({
        key: 'submissions',
        title: `${first.submitterName ?? first.submitterEmail ?? 'Submission'} · ${first.formName}`,
        subtitle: subs.length > 1 ? `Submission to review · ${subs.length} waiting` : 'Submission to review',
        nav: { kind: 'web', path: `/forms/submissions/${first.id}` },
        icon: 'clipboard-list',
        action: { label: 'Review', nav: { kind: 'web', path: `/forms/submissions/${first.id}` } },
      });
    }
    const unfiled = this.queues()?.counts.unfiled ?? 0;
    if (unfiled) {
      rows.push({
        key: 'unfiled',
        title: `${unfiled} ${unfiled === 1 ? 'email' : 'emails'} to file`,
        subtitle: 'Unfiled · senders not tied to an account',
        nav: { kind: 'web', path: '/activity', query: { tab: 'todo', queue: 'unfiled' } },
        icon: 'mail',
        action: { label: 'File', nav: { kind: 'web', path: '/activity', query: { tab: 'todo', queue: 'unfiled' } } },
      });
    }
    const done = this.doneKeys();
    return rows.filter((r) => !done.has(r.key));
  });

  readonly weekOverdueShown = computed(() => this.weekOverdue().slice(0, SECTION_SHOWN));
  readonly weekInvoicesShown = computed(() => this.weekInvoices().slice(0, SECTION_SHOWN));
  readonly todayCount = computed(() => this.weekOverdue().length + this.weekInvoices().length + this.weekToday().length);
  readonly aheadCount = computed(() => this.weekAhead().reduce((n, d) => n + d.rows.length, 0));

  readonly firstRun = computed(() => {
    if (this.loading()) return false;
    return !this.tasks().length && !this.invoices().length && !this.nextStepRows().length;
  });

  private myVisits(): Visit[] {
    return this.visits().filter((v) => v.status === 'IN_PROGRESS' || (v.status === 'SCHEDULED' && new Date(v.endAt).getTime() >= Date.now()));
  }

  async load(): Promise<void> {
    const user = this.auth.currentUser();
    await Promise.all([
      this.can('tasks')
        ? firstValueFrom(this.tasksApi.mine(0))
            .then((t) => this.tasks.set(t as MyTask[]))
            .catch(() => this.tasks.set([]))
            .finally(() => this.tasksLoading.set(false))
        : (this.tasks.set([]), this.tasksLoading.set(false), Promise.resolve()),
      this.can('inbox')
        ? firstValueFrom(this.activity.queues({ mine: true }))
            .then((q) => this.queues.set(q))
            .catch(() => this.queues.set(null))
            .finally(() => this.queuesLoading.set(false))
        : (this.queues.set(null), this.queuesLoading.set(false), Promise.resolve()),
      this.can('invoices')
        ? firstValueFrom(this.money.invoices())
            .then((list) => this.invoices.set(list as WeekInvoice[]))
            .catch(() => this.invoices.set([]))
            .finally(() => this.invoicesLoading.set(false))
        : (this.invoices.set([]), this.invoicesLoading.set(false), Promise.resolve()),
      this.can('bookings')
        ? firstValueFrom(this.bookingsApi.list())
            .then((list) => this.bookings.set(list.filter((b) => b.status === 'CONFIRMED')))
            .catch(() => this.bookings.set([]))
        : Promise.resolve(),
      this.can('stays')
        ? firstValueFrom(this.staysApi.list(this.today, addDaysKey(this.today, LOOKAHEAD_DAYS)))
            .then((list) => this.stays.set(list as WeekStay[]))
            .catch(() => this.stays.set([]))
        : Promise.resolve(),
      this.can('forms')
        ? firstValueFrom(this.api.get<PendingSubmission[]>('/form-admin/pending'))
            .then((s) => this.submissions.set(s))
            .catch(() => this.submissions.set([]))
        : Promise.resolve(),
      this.can('schedule') && user
        ? (() => {
            const from = new Date();
            from.setHours(0, 0, 0, 0);
            const to = new Date(from);
            to.setDate(to.getDate() + LOOKAHEAD_DAYS);
            return firstValueFrom(this.visitsApi.list(from, to))
              .then((list) => this.visits.set(list))
              .catch(() => this.visits.set([]));
          })()
        : Promise.resolve(),
    ]);
  }

  async markDone(row: MyWeekRow): Promise<void> {
    if (!row.done || this.busyRow()) return;
    this.busyRow.set(row.key);
    try {
      await row.done();
      this.doneKeys.update((s) => new Set(s).add(row.key));
      const toast = await this.toasts.create({ message: 'Done', duration: 2000, position: 'top' });
      await toast.present();
    } catch {
      const toast = await this.toasts.create({ message: 'Could not mark done', duration: 2400, position: 'top' });
      await toast.present();
    } finally {
      this.busyRow.set(null);
    }
  }
}
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiService } from './api.service';
import { Person, Task, TaskComment, TaskDetail, TmProject, TmProjectSummary } from './models';
import { addDaysToDate, businessTodayKey, daysBetweenKeys, formatDateOnly, getBusinessTimeZone, localDate } from './dates';

@Injectable({ providedIn: 'root' })
export class TasksService {
  constructor(private readonly api: ApiService) {}

  /** Open tasks assigned to me, plus ones I finished in the last `completedDays` days. */
  mine(completedDays = 0): Observable<Task[]> {
    return this.api.get<Task[]>('/tm/my-tasks', { completedDays });
  }

  forProject(projectId: string, completed: 'incomplete' | 'completed' | 'all' = 'all'): Observable<Task[]> {
    return this.api.get<Task[]>(`/tm/projects/${projectId}/tasks`, { completed });
  }

  setCompleted(id: string, isCompleted: boolean): Observable<Task> {
    return this.api.patch<Task>(`/tm/tasks/${id}`, { isCompleted });
  }

  get(id: string): Observable<TaskDetail> {
    return this.api.get<TaskDetail>(`/tm/tasks/${id}`);
  }

  create(payload: {
    projectId: string;
    name: string;
    sectionId?: string | null;
    parentTaskId?: string | null;
    assigneeId?: string | null;
    dueOn?: string | null;
    description?: string | null;
  }): Observable<Task> {
    return this.api.post<Task>('/tm/tasks', payload);
  }

  update(
    id: string,
    patch: { name?: string; description?: string | null; assigneeId?: string | null; dueOn?: string | null; isCompleted?: boolean },
  ): Observable<Task> {
    return this.api.patch<Task>(`/tm/tasks/${id}`, patch);
  }

  move(id: string, body: { sectionId?: string | null }): Observable<Task> {
    return this.api.post<Task>(`/tm/tasks/${id}/move`, body);
  }

  remove(id: string): Observable<unknown> {
    return this.api.delete(`/tm/tasks/${id}`);
  }

  addComment(taskId: string, body: string): Observable<TaskComment> {
    return this.api.post<TaskComment>(`/tm/tasks/${taskId}/comments`, { body });
  }

  /** Tap an existing reaction chip, or the same emoji from the long-press picker — toggles yours on/off. */
  toggleCommentReaction(commentId: string, emoji: string): Observable<TaskComment> {
    return this.api.post<TaskComment>(`/tm/comments/${commentId}/reactions`, { emoji });
  }

  /** Projects with Tasks turned on (where tasks can be added). */
  projects(): Observable<TmProjectSummary[]> {
    return this.api.get<TmProjectSummary[]>('/tm/projects');
  }

  project(id: string): Observable<TmProject> {
    return this.api.get<TmProject>(`/tm/projects/${id}`);
  }

  addSection(projectId: string, name: string): Observable<unknown> {
    return this.api.post(`/tm/projects/${projectId}/sections`, { name });
  }

  renameSection(sectionId: string, name: string): Observable<unknown> {
    return this.api.patch(`/tm/sections/${sectionId}`, { name });
  }

  people(projectId: string): Observable<Person[]> {
    return this.api.get<Person[]>(`/tm/projects/${projectId}/people`);
  }
}

/** Plain text from the phone to the HTML the web editor stores (one <p> per line). */
export function textToHtml(text: string): string {
  const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return text
    .trim()
    .split(/\n{2,}|\n/)
    .map((line) => `<p>${esc(line) || '<br>'}</p>`)
    .join('');
}

/** Editor HTML back to plain text for editing on the phone. */
export function htmlToText(html: string | null | undefined): string {
  if (!html) return '';
  const div = document.createElement('div');
  div.innerHTML = html.replace(/<\/(p|div|li|h[1-6])>/gi, '\n').replace(/<br\s*\/?>/gi, '\n');
  return (div.textContent ?? '').replace(/\n{3,}/g, '\n\n').trim();
}

export type DueBucket = 'overdue' | 'today' | 'upcoming' | 'later' | 'none';

/** Normalize API due date to local calendar key (YYYY-MM-DD). */
export function dueOnDateKey(dueOn: string | null | undefined): string | null {
  if (!dueOn) return null;
  const key = dueOn.length >= 10 ? dueOn.slice(0, 10) : dueOn;
  return /^\d{4}-\d{2}-\d{2}$/.test(key) ? key : null;
}

/** Calendar day this task is due: dueOn (a date-only day), else dueAt (a moment) on the business's calendar. */
export function taskDueKey(task: Pick<Task, 'dueOn' | 'dueAt'>): string | null {
  const onKey = dueOnDateKey(task.dueOn);
  if (onKey) return onKey;
  if (!task.dueAt) return null;
  const at = new Date(task.dueAt);
  return Number.isNaN(at.getTime()) ? null : localDate(at, getBusinessTimeZone());
}

/** Local-calendar day for a date-only ISO string (YYYY-MM-DD), avoiding UTC shifts. */
export function parseDueOn(dueOn: string): Date {
  const key = dueOnDateKey(dueOn) ?? dueOn;
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
}

/** Overdue lookback + upcoming horizon for the Tasks tab “Due soon” block. */
export const DUE_SOON_OVERDUE_DAYS = 7;
export const DUE_SOON_AHEAD_DAYS = 7;
export const DUE_SOON_SHOWN = 5;

/** Today on the business's calendar, "YYYY-MM-DD". */
export function localTodayKey(now = new Date()): string {
  return businessTodayKey(now);
}

function addDaysToKey(key: string, days: number): string {
  return addDaysToDate(key, days);
}

export type DueSoonSlice = {
  shown: Task[];
  /** Open assigned tasks in the due-soon window (overdue within lookback + next week). */
  inWindow: number;
  /** Assigned open tasks overdue more than {@link DUE_SOON_OVERDUE_DAYS}. */
  olderOverdue: number;
};

/** Open assigned tasks due within the lookback/upcoming window; soonest due first; cap list length. */
export function dueSoonTasks(
  tasks: Task[],
  stillVisibleCompletedIds?: Set<string>,
  now = new Date(),
): DueSoonSlice {
  const today = localTodayKey(now);
  const overdueCutoff = addDaysToKey(today, -DUE_SOON_OVERDUE_DAYS);
  const upcomingEnd = addDaysToKey(today, DUE_SOON_AHEAD_DAYS);

  const open = tasks.filter((t) => !t.isCompleted || stillVisibleCompletedIds?.has(t.id));

  const olderOverdue = open.filter((t) => {
    const key = taskDueKey(t);
    return !!key && key < overdueCutoff;
  }).length;

  const inWindowList = open
    .filter((t) => {
      const key = taskDueKey(t);
      // Assigned open work with no date still belongs here (treat as today).
      return !key || (key >= overdueCutoff && key <= upcomingEnd);
    })
    .sort((a, b) => (taskDueKey(a) ?? today).localeCompare(taskDueKey(b) ?? today));

  return {
    shown: inWindowList.slice(0, DUE_SOON_SHOWN),
    inWindow: inWindowList.length,
    olderOverdue,
  };
}

/** Open tasks due today or overdue, plus any ids still shown as just completed. Oldest due first. */
export function dueTodayAndOverdueTasks(
  tasks: Task[],
  stillVisibleCompletedIds?: Set<string>,
): Task[] {
  return tasks
    .filter(
      (t) =>
        ['overdue', 'today'].includes(dueBucket(t)) &&
        (!t.isCompleted || stillVisibleCompletedIds?.has(t.id)),
    )
    .sort((a, b) => (taskDueKey(a) ?? '').localeCompare(taskDueKey(b) ?? ''));
}

export function dueBucket(task: Pick<Task, 'dueOn' | 'dueAt'>, now = new Date()): DueBucket {
  const key = taskDueKey(task);
  if (!key) return 'none';
  const days = daysBetweenKeys(businessTodayKey(now), key);
  if (days < 0) return 'overdue';
  if (days === 0) return 'today';
  if (days <= 7) return 'upcoming';
  return 'later';
}

export function dueLabel(task: Pick<Task, 'dueOn'>, now = new Date()): string | null {
  const key = dueOnDateKey(task.dueOn);
  if (!key) return null;
  const today = businessTodayKey(now);
  const days = daysBetweenKeys(today, key);
  if (days === 0) return 'Today';
  if (days === 1) return 'Tomorrow';
  if (days === -1) return 'Yesterday';
  return formatDateOnly(key, { year: key.slice(0, 4) !== today.slice(0, 4) });
}

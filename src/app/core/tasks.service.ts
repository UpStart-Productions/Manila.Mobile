import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiService } from './api.service';
import { Task } from './models';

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
}

export type DueBucket = 'overdue' | 'today' | 'upcoming' | 'later' | 'none';

/** Local-calendar day for a date-only ISO string (YYYY-MM-DD), avoiding UTC shifts. */
export function parseDueOn(dueOn: string): Date {
  const [y, m, d] = dueOn.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function dueBucket(task: Pick<Task, 'dueOn'>, now = new Date()): DueBucket {
  if (!task.dueOn) return 'none';
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const days = Math.round((parseDueOn(task.dueOn).getTime() - today.getTime()) / 86400000);
  if (days < 0) return 'overdue';
  if (days === 0) return 'today';
  if (days <= 7) return 'upcoming';
  return 'later';
}

export function dueLabel(task: Pick<Task, 'dueOn'>, now = new Date()): string | null {
  if (!task.dueOn) return null;
  const due = parseDueOn(task.dueOn);
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const days = Math.round((due.getTime() - today.getTime()) / 86400000);
  if (days === 0) return 'Today';
  if (days === 1) return 'Tomorrow';
  if (days === -1) return 'Yesterday';
  const sameYear = due.getFullYear() === today.getFullYear();
  return due.toLocaleDateString(undefined, { month: 'short', day: 'numeric', ...(sameYear ? {} : { year: 'numeric' }) });
}

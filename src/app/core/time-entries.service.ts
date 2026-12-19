import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiService } from './api.service';
import { TimeEntry } from './models';

@Injectable({ providedIn: 'root' })
export class TimeEntriesService {
  constructor(private readonly api: ApiService) {}

  list(params: { userId?: string; from?: string; to?: string }): Observable<TimeEntry[]> {
    return this.api.get<TimeEntry[]>('/time-entries', params);
  }

  get(id: string): Observable<TimeEntry> {
    return this.api.get<TimeEntry>(`/time-entries/${id}`);
  }

  /** Starts a running timer (no stoppedAt). The API allows one running timer per person. */
  start(payload: { projectId: string; description?: string; projectTaskId?: string; isBillable?: boolean }): Observable<TimeEntry> {
    return this.api.post<TimeEntry>('/time-entries', { ...payload, startedAt: new Date().toISOString() });
  }

  /** A finished entry from hours alone (Harvest's "duration" mode): 9:00 that day plus the hours, like the web form. */
  createManual(payload: EntryInput): Observable<TimeEntry> {
    return this.api.post<TimeEntry>('/time-entries', { ...entryBody(payload), ...span(payload.day, payload.minutes) });
  }

  update(id: string, payload: EntryInput, keepStart?: string): Observable<TimeEntry> {
    const start = keepStart ? sameTimeOnDay(keepStart, payload.day) : undefined;
    return this.api.put<TimeEntry>(`/time-entries/${id}`, { ...entryBody(payload), ...span(payload.day, payload.minutes, start) });
  }

  /** Change project, task, notes or billable without touching the times (e.g. a running timer). */
  updateDetails(id: string, patch: { projectId?: string; projectTaskId?: string | null; description?: string; isBillable?: boolean }): Observable<TimeEntry> {
    return this.api.put<TimeEntry>(`/time-entries/${id}`, {
      ...patch,
      projectTaskId: patch.projectTaskId || undefined,
      description: patch.description?.trim() || undefined,
    });
  }

  remove(id: string): Observable<unknown> {
    return this.api.delete(`/time-entries/${id}`);
  }

  stop(id: string): Observable<TimeEntry> {
    return this.api.post<TimeEntry>(`/time-entries/${id}/stop`);
  }

  restart(id: string): Observable<TimeEntry> {
    return this.api.post<TimeEntry>(`/time-entries/${id}/restart`);
  }
}

/** Minutes for an entry; a running one counts up to now. */
export function entryMinutes(e: TimeEntry, now = Date.now()): number {
  if (e.durationMin != null && e.stoppedAt) return e.durationMin;
  return Math.max(0, Math.round((now - new Date(e.startedAt).getTime()) / 60000));
}

export function formatMinutes(min: number): string {
  const h = Math.floor(min / 60);
  const m = Math.round(min % 60);
  return `${h}:${String(m).padStart(2, '0')}`;
}

/** h:mm:ss for a live timer. */
export function formatElapsed(startedAt: string, now = Date.now()): string {
  const s = Math.max(0, Math.floor((now - new Date(startedAt).getTime()) / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return `${h}:${String(m).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

export function startOfWeek(d = new Date()): Date {
  const day = (d.getDay() + 6) % 7; // Monday = 0
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() - day);
}

export interface EntryInput {
  /** Local calendar day the time belongs to. */
  day: Date;
  minutes: number;
  projectId: string;
  projectTaskId?: string | null;
  description?: string;
  isBillable?: boolean;
}

function entryBody(p: EntryInput) {
  return {
    projectId: p.projectId,
    ...(p.projectTaskId ? { projectTaskId: p.projectTaskId } : {}),
    description: p.description?.trim() || undefined,
    ...(p.isBillable !== undefined ? { isBillable: p.isBillable } : {}),
  };
}

function span(day: Date, minutes: number, start?: Date) {
  const s = start ?? new Date(day.getFullYear(), day.getMonth(), day.getDate(), 9, 0, 0, 0);
  return { startedAt: s.toISOString(), stoppedAt: new Date(s.getTime() + minutes * 60000).toISOString() };
}

function sameTimeOnDay(iso: string, day: Date): Date {
  const d = new Date(iso);
  d.setFullYear(day.getFullYear(), day.getMonth(), day.getDate());
  return d;
}

/** "1:30", "1.5", "90m", "2h" -> minutes. Null when it can't be read. */
export function parseHours(text: string): number | null {
  const t = text.trim().toLowerCase();
  if (!t) return null;
  let m = t.match(/^(\d{1,2}):(\d{1,2})$/);
  if (m) return Number(m[1]) * 60 + Number(m[2]);
  m = t.match(/^(\d+)\s*m(in)?$/);
  if (m) return Number(m[1]);
  m = t.match(/^(\d*\.?\d+)\s*h?$/);
  if (m) return Math.round(parseFloat(m[1]) * 60);
  return null;
}

export function sameDay(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

export function addDays(d: Date, n: number): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
}

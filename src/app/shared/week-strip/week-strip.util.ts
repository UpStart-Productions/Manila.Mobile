import { addDays, sameDay, startOfWeek } from '../../core/time-entries.service';

/** yyyy-mm-dd in local time. */
export function localIsoDate(d: Date): string {
  return new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
}

/** Monday of this week as yyyy-mm-dd. */
export function isoWeekStart(d = new Date()): string {
  return localIsoDate(startOfWeek(d));
}

export function isoDow(iso: string): string {
  return new Date(`${iso.slice(0, 10)}T12:00:00`).toLocaleDateString(undefined, { weekday: 'short' }).toUpperCase();
}

export function isoToDate(iso: string): Date {
  const [y, m, day] = iso.slice(0, 10).split('-').map(Number);
  return new Date(y, m - 1, day);
}

/** Harvest-style pill for a selected calendar day. */
export function dayPillLabel(iso: string, today = new Date()): string {
  const d = isoToDate(iso);
  const label = d.toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' });
  if (sameDay(d, today)) return `Today: ${label}`;
  const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1);
  if (sameDay(d, yesterday)) return `Yesterday: ${label}`;
  return label;
}

/** Mon–Sun range label for week navigation. */
export function weekRangeLabel(weekStartIso: string, today = new Date()): string {
  const s = isoToDate(weekStartIso);
  const e = new Date(s.getFullYear(), s.getMonth(), s.getDate() + 6);
  const thisWeek = sameDay(s, startOfWeek(today));
  if (thisWeek) return 'This week';
  const lastWeek = new Date(startOfWeek(today).getFullYear(), startOfWeek(today).getMonth(), startOfWeek(today).getDate() - 7);
  if (sameDay(s, lastWeek)) return 'Last week';
  const sameMonth = s.getMonth() === e.getMonth();
  const a = s.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  const b = e.toLocaleDateString(undefined, sameMonth ? { day: 'numeric' } : { month: 'short', day: 'numeric' });
  return `${a} – ${b}`;
}
import type { CalendarCell } from './calendar.types';
import { addDaysLocal, isoDate, parseIso } from './calendar-dates';

export const CALENDAR_WEEKDAY_LETTERS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

/** yyyy-mm for the month containing a local date. */
export function localMonthKey(d: Date): string {
  const m = String(d.getMonth() + 1).padStart(2, '0');
  return `${d.getFullYear()}-${m}`;
}

/** Six-week Sunday-first grid around a month (42 local yyyy-mm-dd). Same shape as the rental calendar. */
export function localMonthGrid(monthAnchor: Date): string[] {
  const first = new Date(monthAnchor.getFullYear(), monthAnchor.getMonth(), 1);
  const start = new Date(first);
  start.setDate(first.getDate() - first.getDay());
  return Array.from({ length: 42 }, (_, i) => isoDate(addDaysLocal(start, i)));
}

export function localMonthGridForKey(monthYyyyMm: string): string[] {
  const [y, m] = monthYyyyMm.split('-').map(Number);
  return localMonthGrid(new Date(y, m - 1, 1));
}

/** Local month grid for round date picking — includes faded days from adjacent months. */
export function plainMonthCells(month: Date, todayIso = isoDate(new Date())): CalendarCell[] {
  const monthKey = localMonthKey(month);
  return localMonthGrid(month).map((iso) => {
    const d = parseIso(iso);
    return {
      type: 'day',
      iso,
      day: d.getDate(),
      label: d.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' }),
      isToday: iso === todayIso,
      inMonth: iso.slice(0, 7) === monthKey,
    };
  });
}

export function dueDateQuickPicks(): { label: string; value: string }[] {
  const today = new Date();
  const daysToMonday = ((8 - today.getDay()) % 7) || 7;
  return [
    { label: 'Today', value: isoDate(today) },
    { label: 'Tomorrow', value: isoDate(addDaysLocal(today, 1)) },
    { label: 'Next Monday', value: isoDate(addDaysLocal(today, daysToMonday)) },
  ];
}
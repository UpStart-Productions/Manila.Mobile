import { dateKey, formatDay } from '../../core/dates';

/** yyyy-mm-dd of a Date in the phone's own zone (what a date picker shows). */
export function isoDate(d: Date): string {
  return dateKey(d);
}

export function parseIso(value: string): Date {
  const [y, m, d] = value.slice(0, 10).split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function addDaysLocal(d: Date, n: number): Date {
  const out = new Date(d);
  out.setDate(out.getDate() + n);
  return out;
}

/** Human label for a yyyy-mm-dd value (form fields, picker rows), by its own day. */
export function formatIsoDateLabel(iso: string): string {
  return formatDay(iso, { month: 'short', day: 'numeric', year: 'numeric' });
}
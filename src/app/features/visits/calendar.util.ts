import type { CalendarStay } from '../../core/stays.service';
import type { Visit } from '../../core/models';
import { visitDay } from './visits.util';

export type CalKind = 'guest' | 'owner' | 'block';

/** One square on the rental calendar. */
export interface CalDay {
  date: string;
  day: number;
  inMonth: boolean;
  isToday: boolean;
  /** Upper-left half: the stay checking out, or the night before. */
  left: CalKind | null;
  /** Lower-right half: the stay checking in, or the night after. */
  right: CalKind | null;
  /** Someone checks out and someone else checks in the same day: the red line. */
  turnover: boolean;
  /** Your visits that day. */
  visits: Visit[];
}

const KIND: Record<CalendarStay['kind'], CalKind> = {
  GUEST: 'guest',
  OWNER: 'owner',
  BLOCK: 'block',
  WORK_ORDER: 'block',
};

/** "YYYY-MM-DD" plus n days. */
export function addDays(date: string, n: number): string {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export function todayKey(): string {
  return new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
}

/** One property's stays and your visits laid onto days. */
export function calendarDays(dates: string[], stays: CalendarStay[], visits: Visit[], month?: string): CalDay[] {
  const booked = stays.filter((s) => s.status === 'BOOKED');
  const today = todayKey();
  return dates.map((date) => {
    const out = booked.find((s) => s.departure === date);
    const inn = booked.find((s) => s.arrival === date);
    const night = booked.find((s) => s.arrival < date && s.departure > date);
    return {
      date,
      day: Number(date.slice(8, 10)),
      inMonth: !month || date.startsWith(month),
      isToday: date === today,
      left: night ? KIND[night.kind] : out ? KIND[out.kind] : null,
      right: night ? KIND[night.kind] : inn ? KIND[inn.kind] : null,
      turnover: !!out && !!inn && out.kind !== 'BLOCK' && inn.kind !== 'BLOCK',
      visits: visits.filter((v) => visitDay(v.startAt, v.timezone) === date),
    };
  });
}

/** Stay halves + turnover on the rental month grid (theme: .manila-cal-day). */
export function calStayClass(d: CalDay): string {
  /** Check-out day or turnover (check-out + check-in); not a full occupied night. */
  const checkoutBorder = !!d.left && (!d.right || d.turnover);
  return [
    d.left ? `l-${d.left}` : '',
    d.right ? `r-${d.right}` : '',
    d.turnover ? 'is-turn' : '',
    checkoutBorder ? 'is-checkout' : '',
    d.inMonth ? '' : 'is-other-month',
  ]
    .filter(Boolean)
    .join(' ');
}

/** Classes for a day square (theme: .manila-cal-day). */
export function calDayClass(d: CalDay, selected?: string | null): string {
  return ['manila-cal-day', calStayClass(d), d.isToday ? 'is-today' : '', selected === d.date ? 'is-selected' : ''].filter(Boolean).join(' ');
}

/** Screen-reader label for a rental calendar day. */
export function calDayAria(d: CalDay): string {
  const parts = [d.date];
  if (d.turnover) parts.push('turnover: a check-out and a check-in');
  else if (d.left && d.right) parts.push(d.left === 'block' ? 'blocked' : 'occupied');
  else if (d.right) parts.push('check-in');
  else if (d.left) parts.push('check-out');
  if (d.visits.length) parts.push(`${d.visits.length} service${d.visits.length === 1 ? '' : 's'} of yours`);
  return parts.join(', ');
}

/** The six weeks shown for a month ("YYYY-MM"), Sunday first. */
export function monthGrid(month: string): string[] {
  const first = `${month}-01`;
  const weekday = new Date(`${first}T12:00:00Z`).getUTCDay();
  const start = addDays(first, -weekday);
  return Array.from({ length: 42 }, (_, i) => addDays(start, i));
}

export function shiftMonth(month: string, n: number): string {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return d.toISOString().slice(0, 7);
}

export function monthLabel(month: string): string {
  return new Date(`${month}-01T12:00:00Z`).toLocaleDateString(undefined, { month: 'long', year: 'numeric', timeZone: 'UTC' });
}

/** "Sun Dec 6" for a local date. */
export function dayLabel(date: string): string {
  return new Date(`${date}T12:00:00Z`).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' });
}

export const WEEKDAY_LETTERS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

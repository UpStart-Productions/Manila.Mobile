/** Date keys and labels for My week (matches web dashboard today / this week). All of it goes through core/dates.ts. */
import {
  addDaysToDate,
  businessTodayKey,
  dateOnlyKey as storedDayKey,
  daysBetweenKeys as daysFromTo,
  formatBusinessMoment,
  formatDay,
  getBusinessTimeZone,
  localDate,
  parseDateKey as parseDayKey,
} from '../../core/dates';

/** Today on the business's calendar, "YYYY-MM-DD". */
export function todayKey(now = new Date()): string {
  return businessTodayKey(now);
}

/** "YYYY-MM-DD" as a local Date at midnight (for day arithmetic only). */
export function parseDateKey(key: string): Date | null {
  return parseDayKey(key);
}

/** The business-calendar day of a moment (a visit start, a booking arrival). */
export function dateKey(d: Date): string {
  return localDate(d, getBusinessTimeZone());
}

export function addDaysKey(key: string, days: number): string {
  return storedDayKey(key) ? addDaysToDate(key, days) : key;
}

export function daysBetween(fromIso: string, to = Date.now()): number {
  return Math.floor((to - new Date(fromIso).getTime()) / 86_400_000);
}

/** Stored follow-up / next-step / due dates are calendar days (YYYY-MM-DD), not instants. */
export function dateOnlyKey(iso: string | null | undefined): string | null {
  return storedDayKey(iso);
}

/** Whole calendar days from a date-only key through today (positive = past). */
export function daysBetweenKeys(fromKey: string, today = todayKey()): number {
  return storedDayKey(fromKey) && storedDayKey(today) ? daysFromTo(fromKey, today) : 0;
}

export function dueLabelDay(dueOn: string | null, today = todayKey()): string {
  if (!dueOn) return '';
  const key = storedDayKey(dueOn);
  if (!key) return dueOn;
  if (key === today) return 'Today';
  if (key === addDaysToDate(today, 1)) return 'Tomorrow';
  if (key === addDaysToDate(today, -1)) return 'Yesterday';
  const diff = daysFromTo(today, key);
  if (diff > 1 && diff < 7) return formatDay(key, { weekday: 'long' });
  return formatDay(key, { month: 'short', day: 'numeric', ...(key.slice(0, 4) === today.slice(0, 4) ? {} : { year: 'numeric' }) });
}

/** A moment, as a long day on the business's calendar ("Friday, December 18"). */
export function longDate(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return formatBusinessMoment(d, longOptions(dateKey(d)));
}

/** Follow-up dates: the stored calendar day, so midnight UTC is not the previous local day. */
export function longDateOnly(iso: string | null | undefined): string {
  const key = storedDayKey(iso);
  if (!key) return longDate(iso);
  return formatDay(key, longOptions(key));
}

function longOptions(key: string): Intl.DateTimeFormatOptions {
  const sameYear = key.slice(0, 4) === todayKey().slice(0, 4);
  return { weekday: 'long', month: 'long', day: 'numeric', ...(sameYear ? {} : { year: 'numeric' }) };
}

/** "15:00" -> "3:00 PM". */
export function time12(hhmm: string): string {
  const [h, m] = hhmm.split(':').map(Number);
  return new Date(2000, 0, 1, h, m).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
}

export function relativeTime(iso: string): string {
  const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (mins < 60) return `${Math.max(mins, 1)}m ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 48) return `${hrs}h ago`;
  const days = Math.round(hrs / 24);
  return days === 1 ? '1 day ago' : `${days}d ago`;
}

/** Matches pipeline board “Contacted …” copy. */
export function lastContactLabel(iso: string | null | undefined, today = todayKey()): string {
  if (!iso) return 'No contact yet';
  const key = dateOnlyKey(iso);
  if (key) {
    const days = daysBetweenKeys(key, today);
    if (days === 0) return 'Contacted today';
    return days === 1 ? 'Contacted 1 day ago' : `Contacted ${days} days ago`;
  }
  const days = daysBetween(iso);
  if (days === 0) return 'Contacted today';
  return days === 1 ? 'Contacted 1 day ago' : `Contacted ${days} days ago`;
}
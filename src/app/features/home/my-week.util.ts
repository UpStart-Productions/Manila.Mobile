/** Date keys and labels for My week (matches web dashboard today / this week). */

export function todayKey(now = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseDateKey(key: string): Date | null {
  const [y, m, d] = key.split('-').map(Number);
  if (!y || !m || !d) return null;
  return new Date(y, m - 1, d);
}

export function dateKey(d: Date): string {
  return todayKey(d);
}

export function addDaysKey(key: string, days: number): string {
  const d = parseDateKey(key);
  if (!d) return key;
  d.setDate(d.getDate() + days);
  return dateKey(d);
}

export function daysBetween(fromIso: string, to = Date.now()): number {
  return Math.floor((to - new Date(fromIso).getTime()) / 86_400_000);
}

/** Stored follow-up / next-step dates are calendar days (YYYY-MM-DD), not instants. */
export function dateOnlyKey(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const key = iso.length >= 10 ? iso.slice(0, 10) : iso;
  return /^\d{4}-\d{2}-\d{2}$/.test(key) ? key : null;
}

/** Whole calendar days from a date-only key through today (positive = past). */
export function daysBetweenKeys(fromKey: string, today = todayKey()): number {
  const from = parseDateKey(fromKey);
  const to = parseDateKey(today);
  if (!from || !to) return 0;
  return Math.round((to.getTime() - from.getTime()) / 86_400_000);
}

export function dueLabelDay(dueOn: string | null, today = todayKey()): string {
  if (!dueOn) return '';
  if (dueOn === today) return 'Today';
  if (dueOn === addDaysKey(today, 1)) return 'Tomorrow';
  if (dueOn === addDaysKey(today, -1)) return 'Yesterday';
  const d = parseDateKey(dueOn);
  if (!d) return dueOn;
  const diff = Math.round((d.getTime() - parseDateKey(today)!.getTime()) / 86_400_000);
  if (diff > 1 && diff < 7) return d.toLocaleDateString('en-US', { weekday: 'long' });
  const sameYear = d.getFullYear() === new Date().getFullYear();
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', ...(sameYear ? {} : { year: 'numeric' }) });
}

export function longDate(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return formatLongDate(d);
}

/** Follow-up dates: use the stored calendar day so UTC midnight is not the previous local day. */
export function longDateOnly(iso: string | null | undefined): string {
  const key = dateOnlyKey(iso);
  const d = key ? parseDateKey(key) : null;
  if (!d) return longDate(iso);
  return formatLongDate(d);
}

function formatLongDate(d: Date): string {
  const sameYear = d.getFullYear() === new Date().getFullYear();
  return d.toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: sameYear ? undefined : 'numeric',
  });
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
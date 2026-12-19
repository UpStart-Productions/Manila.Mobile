/**
 * THE one place for dates and time zones in the mobile app. A copy of the web app's shared module
 * (Manila.Platform libs/shared/src/lib/dates.ts): keep the two in step, and change that one first.
 *
 * Three kinds of values:
 *
 * 1. Date-only values (issue date, due date, expense date, next step date): a calendar day with no time. Kept as a
 *    "YYYY-MM-DD" key, stored by the API as midnight UTC of that day, and always read and shown by their UTC day
 *    (`dateOnlyKey`, `formatDateOnly`, `formatDay`). Shown in the phone's zone they move a day early in the Americas.
 * 2. Moments (createdAt, paidAt, startedAt, a visit's start): a real instant. Shown in the business's zone
 *    (`formatBusinessMoment`, `formatInZone`). Older paid dates saved as midnight UTC show their stored day
 *    (`formatMomentDay`).
 * 3. "Today": the business's local day (`businessTodayKey()`), or a property's (`localDate(new Date(), tz)`).
 *    Never `toISOString().slice(0, 10)` (tomorrow after 4 pm Pacific) or `getTimezoneOffset` arithmetic.
 *
 * Don't convert dates anywhere else: add what you need here (and to the web module).
 */

/** Same default as the API (libs/shared time-zones.ts). */
export const DEFAULT_TIME_ZONE = 'America/Los_Angeles';

/* ----------------------------------------------------------------------------------------------------------------
 * The business's time zone (GET /users/me `timeZone`, set on sign-in and tenant switch)
 * ------------------------------------------------------------------------------------------------------------- */

let businessTimeZone = DEFAULT_TIME_ZONE;

export function getBusinessTimeZone(): string {
  return businessTimeZone;
}

export function setBusinessTimeZone(timeZone: string | null | undefined): void {
  businessTimeZone = timeZone && isValidTimeZone(timeZone) ? timeZone : DEFAULT_TIME_ZONE;
}

/** Today on the business's calendar, "YYYY-MM-DD". */
export function businessTodayKey(at: Date = new Date()): string {
  return localDate(at, businessTimeZone);
}

/** A moment shown in the business's zone ("Dec 18", "Dec 18, 3:05 PM", …). */
export function formatBusinessMoment(at: Date | string, options: Intl.DateTimeFormatOptions): string {
  return formatInZone(at, businessTimeZone, options);
}

/** A moment that may be known only by its day (an invoice's paidAt), on the business's calendar. */
export function formatBusinessMomentDay(at: Date | string, options: Intl.DateTimeFormatOptions): string {
  return formatMomentDay(at, businessTimeZone, options);
}

/** Midnight at the start of a "YYYY-MM-DD" day on the business's calendar, as an instant (API date ranges). */
export function businessDayStart(key: string): Date {
  return zonedToUtc(key, '00:00', businessTimeZone);
}

/** The business-calendar day of a moment that may be known only by its day (an invoice's paidAt). */
export function businessMomentDayKey(at: Date | string): string {
  const iso = typeof at === 'string' ? at : at.toISOString();
  return isStoredDateOnly(iso) ? (dateOnlyKey(iso) ?? '') : localDate(new Date(iso), businessTimeZone);
}

/** The start of the business's current month as an instant, for "this month" API filters. */
export function businessMonthStart(at: Date = new Date()): Date {
  return zonedToUtc(`${businessTodayKey(at).slice(0, 7)}-01`, '00:00', businessTimeZone);
}

const KEY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

/* ----------------------------------------------------------------------------------------------------------------
 * Time zones
 * ------------------------------------------------------------------------------------------------------------- */

export function isValidTimeZone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

/** Offset (minutes) of `timeZone` from UTC at the given instant. */
function offsetMinutes(timeZone: string, at: Date): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    // hourCycle is standard; the app's TypeScript lib predates it in DateTimeFormatOptions.
  } as Intl.DateTimeFormatOptions).formatToParts(at);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  const asUtc = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'), get('second'));
  return Math.round((asUtc - at.getTime()) / 60000);
}

/** The instant for local date "YYYY-MM-DD" and time "HH:mm" in `timeZone` (daylight saving handled). */
export function zonedToUtc(date: string, time: string, timeZone: string): Date {
  const [y, m, d] = date.split('-').map(Number);
  const [hh, mm] = time.split(':').map(Number);
  const guess = Date.UTC(y, m - 1, d, hh, mm);
  let ts = guess - offsetMinutes(timeZone, new Date(guess)) * 60000;
  // Second pass settles times near a daylight-saving change.
  ts = guess - offsetMinutes(timeZone, new Date(ts)) * 60000;
  return new Date(ts);
}

/** Local "YYYY-MM-DD" of a moment in `timeZone`. `localDate(new Date(), tz)` is today there. */
export function localDate(at: Date, timeZone: string): string {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(at);
  } catch {
    return new Intl.DateTimeFormat('en-CA', { timeZone: DEFAULT_TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' }).format(at);
  }
}

/** Local "HH:mm" (24-hour) of a moment in `timeZone`. */
export function localTime(at: Date, timeZone: string): string {
  return new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' } as Intl.DateTimeFormatOptions).format(at);
}

/**
 * A moment that may only be known by its day (an invoice's paidAt): older records saved the day as midnight UTC, which
 * shows as the day before in the Americas. Those show their stored day; real moments show in `timeZone`.
 */
export function formatMomentDay(at: Date | string, timeZone: string | undefined, options: Intl.DateTimeFormatOptions, locale = 'en-US'): string {
  const iso = typeof at === 'string' ? at : at.toISOString();
  return isStoredDateOnly(iso) ? formatDay(iso, options, locale) : formatInZone(at, timeZone, options, locale);
}

/** A moment shown in a time zone (undefined: the viewer's own). Use for createdAt, paidAt, visit starts. */
export function formatInZone(at: Date | string, timeZone: string | undefined, options: Intl.DateTimeFormatOptions, locale = 'en-US'): string {
  const d = typeof at === 'string' ? new Date(at) : at;
  return d.toLocaleString(locale, { ...options, timeZone });
}

/** Short zone name at a moment ("PST", "PDT"); the zone id itself if the runtime has none. */
export function zoneAbbreviation(at: Date, timeZone: string): string {
  try {
    return new Intl.DateTimeFormat('en-US', { timeZone, timeZoneName: 'short' }).formatToParts(at).find((p) => p.type === 'timeZoneName')?.value ?? timeZone;
  } catch {
    return timeZone;
  }
}

/* ----------------------------------------------------------------------------------------------------------------
 * Date-only values ("YYYY-MM-DD", stored as midnight UTC)
 * ------------------------------------------------------------------------------------------------------------- */

/** The "YYYY-MM-DD" of a stored date-only value (ISO string, Date at midnight UTC, or a key). Null if none. */
export function dateOnlyKey(value: string | Date | null | undefined): string | null {
  if (value == null || value === '') return null;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value.toISOString().slice(0, 10);
  const key = value.trim().slice(0, 10);
  return KEY_RE.test(key) ? key : null;
}

/** True for a value stored as a date-only day: "YYYY-MM-DD" or exactly midnight UTC. */
export function isStoredDateOnly(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}(T00:00:00(\.000)?Z)?$/.test(value.trim());
}

/** Same as dateOnlyKey for strings (older name). */
export function dateOnlyKeyFromIso(iso: string | null | undefined): string | null {
  return dateOnlyKey(iso);
}

/** The Date to store for a date-only key: midnight UTC of that day. */
export function dateOnlyFromKey(key: string): Date {
  return new Date(`${key.slice(0, 10)}T00:00:00.000Z`);
}

/** A date-only value for the local day of a moment (default: today) in `timeZone`. */
export function dateOnlyOf(at: Date = new Date(), timeZone: string = DEFAULT_TIME_ZONE): Date {
  return dateOnlyFromKey(localDate(at, timeZone));
}

/** dateOnlyOf plus n calendar days. */
export function dateOnlyPlusDays(at: Date, n: number, timeZone: string = DEFAULT_TIME_ZONE): Date {
  return dateOnlyFromKey(addDaysToDate(localDate(at, timeZone), n));
}

/**
 * The moment to store for a timestamp known only by its day (an invoice marked paid on a date, a bank line's date):
 * noon of that day in the tenant's zone, so it shows as that day everywhere. Midnight UTC shows as the day before.
 */
export function instantForDateOnly(date: string | Date, timeZone: string = DEFAULT_TIME_ZONE): Date {
  return zonedToUtc(dateOnlyKey(date) ?? localDate(new Date(), timeZone), '12:00', timeZone);
}

/** "YYYY-MM-DD" plus n days (calendar arithmetic, no time zone involved). */
export function addDaysToDate(date: string, n: number): string {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

/** 0 = Sunday … 6 = Saturday for a "YYYY-MM-DD". */
export function weekdayOf(date: string): number {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

/** Signed whole days from one "YYYY-MM-DD" to another (negative when `toKey` is earlier). */
export function daysBetweenKeys(fromKey: string, toKey: string): number {
  return Math.round((dateOnlyFromKey(toKey).getTime() - dateOnlyFromKey(fromKey).getTime()) / 86_400_000);
}

/** Whole days from one date-only value to another key (never negative). */
export function daysBetweenDateOnlyKeys(fromIso: string | null | undefined, toKey: string): number | null {
  const from = dateOnlyKey(fromIso);
  const to = dateOnlyKey(toKey);
  if (!from || !to) return null;
  return Math.max(0, Math.round((dateOnlyFromKey(to).getTime() - dateOnlyFromKey(from).getTime()) / 86_400_000));
}

export function isDateOnlyBefore(iso: string | null | undefined, todayKey: string): boolean {
  const key = dateOnlyKey(iso);
  return Boolean(key && key < todayKey);
}

/** A date-only value shown with any Intl options, by its stored day ("Dec 18, 2026", "Friday, December 18"). */
export function formatDay(value: string | Date | null | undefined, options: Intl.DateTimeFormatOptions, locale = 'en-US'): string {
  const key = dateOnlyKey(value);
  if (!key) return '';
  return dateOnlyFromKey(key).toLocaleDateString(locale, { ...options, timeZone: 'UTC' });
}

/** "Dec 18" or, with year, "Dec 18, 2026", for a date-only value. */
export function formatDateOnly(value: string | Date | null | undefined, options: { year?: boolean } = {}): string {
  return formatDay(value, { month: 'short', day: 'numeric', ...(options.year ? { year: 'numeric' } : {}) });
}

/** "YYYY-MM" plus n months. */
export function shiftMonth(monthYyyyMm: string, delta: number): string {
  const [y, m] = monthYyyyMm.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1 + delta, 1)).toISOString().slice(0, 7);
}

/** The year of a date-only value (its stored day, not the viewer's). */
export function dateOnlyYear(value: string | Date): number {
  return Number((dateOnlyKey(value) ?? '0').slice(0, 4));
}

/* ----------------------------------------------------------------------------------------------------------------
 * Browser-local days (date pickers). Admin only: on the server, local is UTC, so use localDate with a zone there.
 * ------------------------------------------------------------------------------------------------------------- */

/** "YYYY-MM-DD" of a Date in the device's own zone (what a date picker shows). */
export function dateKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/** "YYYY-MM-DD" (or the leading date of an ISO string) as a local Date at midnight, for date pickers. */
export function parseDateKey(value: string): Date | null {
  const match = KEY_RE.exec(value.trim().slice(0, 10));
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(year, month - 1, day);
  if (Number.isNaN(date.getTime()) || date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) {
    return null;
  }
  return date;
}

/** "YYYY-MM-DD" from a PrimeNG datepicker day cell ({ month } is 0-based). */
export function dateKeyFromPickerCell(cell: { day: number; month: number; year: number }): string {
  return dateKey(new Date(cell.year, cell.month, cell.day));
}

/** Now (or a moment) as a `datetime-local` input value in the device's zone, e.g. "2026-10-17T14:30". */
export function localDateTimeInput(at: Date = new Date()): string {
  return `${dateKey(at)}T${String(at.getHours()).padStart(2, '0')}:${String(at.getMinutes()).padStart(2, '0')}`;
}

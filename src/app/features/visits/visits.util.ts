import type { Visit } from '../../core/models';
import { addDaysToDate, formatInZone, getBusinessTimeZone, localDate } from '../../core/dates';

/** "9:00 AM" in the visit's own time zone (the property's), not the phone's. */
export function visitTime(iso: string, timeZone?: string): string {
  return formatInZone(iso, timeZone || getBusinessTimeZone(), { hour: 'numeric', minute: '2-digit' });
}

/** Local "YYYY-MM-DD" of an instant in a time zone. */
export function visitDay(iso: string, timeZone?: string): string {
  return localDate(new Date(iso), timeZone || getBusinessTimeZone());
}

/** "Today", "Tomorrow" or "Fri, Dec 4". */
export function visitDayLabel(iso: string, timeZone?: string): string {
  const day = visitDay(iso, timeZone);
  const today = visitDay(new Date().toISOString(), timeZone);
  if (day === today) return 'Today';
  if (day === addDaysToDate(today, 1)) return 'Tomorrow';
  return formatInZone(iso, timeZone || getBusinessTimeZone(), { weekday: 'short', month: 'short', day: 'numeric' });
}

/** Short weekday and day number for a date tile ("FRI", "4"). */
export function visitDayTile(iso: string, timeZone?: string): { weekday: string; day: string } {
  const zone = timeZone || getBusinessTimeZone();
  return {
    weekday: formatInZone(iso, zone, { weekday: 'short' }).toUpperCase(),
    day: formatInZone(iso, zone, { day: 'numeric' }),
  };
}

/** When it is: "11:00 AM – 2:00 PM", or "Sometime this day" for a window of whole days. */
export function visitWhen(v: Pick<Visit, 'startAt' | 'endAt' | 'allDay' | 'timezone'>): string {
  if (v.allDay) {
    const last = new Date(new Date(v.endAt).getTime() - 60000).toISOString();
    const first = visitDayLabel(v.startAt, v.timezone);
    const end = visitDayLabel(last, v.timezone);
    return first === end ? `Sometime ${first.toLowerCase() === 'today' ? 'today' : first}` : `Sometime ${first} – ${end}`;
  }
  return `${visitTime(v.startAt, v.timezone)} – ${visitTime(v.endAt, v.timezone)}`;
}

/** "HH:mm" to "4:00 PM". */
export function clockLabel(hhmm: string): string {
  const [h, m] = hhmm.split(':').map(Number);
  if (!Number.isFinite(h)) return hhmm;
  const d = new Date(2000, 0, 1, h, m || 0);
  return d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
}

/** Minutes as hours: "3 hrs", "2.5 hrs", "1 hr". */
export function hoursLabel(min: number): string {
  const h = Math.round((min / 60) * 100) / 100;
  return `${h} ${h === 1 ? 'hr' : 'hrs'}`;
}

/** Planned minutes of a visit (its scheduled length). */
export function plannedMinutes(v: Pick<Visit, 'startAt' | 'endAt'>): number {
  return Math.max(0, Math.round((new Date(v.endAt).getTime() - new Date(v.startAt).getTime()) / 60000));
}


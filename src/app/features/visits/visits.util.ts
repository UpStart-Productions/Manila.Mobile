import type { Visit } from '../../core/models';

/** "9:00 AM" in the visit's own time zone (the property's), not the phone's. */
export function visitTime(iso: string, timeZone?: string): string {
  return new Date(iso).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit', timeZone });
}

/** Local "YYYY-MM-DD" of an instant in a time zone. */
export function visitDay(iso: string, timeZone?: string): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(iso));
}

/** "Today", "Tomorrow" or "Fri, Dec 4". */
export function visitDayLabel(iso: string, timeZone?: string): string {
  const day = visitDay(iso, timeZone);
  const today = visitDay(new Date().toISOString(), timeZone);
  const tomorrow = visitDay(new Date(Date.now() + 86400000).toISOString(), timeZone);
  if (day === today) return 'Today';
  if (day === tomorrow) return 'Tomorrow';
  return new Date(iso).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', timeZone });
}

/** Short weekday and day number for a date tile ("FRI", "4"). */
export function visitDayTile(iso: string, timeZone?: string): { weekday: string; day: string } {
  const d = new Date(iso);
  return {
    weekday: d.toLocaleDateString(undefined, { weekday: 'short', timeZone }).toUpperCase(),
    day: d.toLocaleDateString(undefined, { day: 'numeric', timeZone }),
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


import type { CalDay } from '../../features/visits/calendar.util';

export type CalendarPurpose = 'due' | 'week';

export type CalendarPickOptions = {
  value?: string | null;
  /** due = tasks/forms (quick picks, optional remove). week = week strip jump. */
  purpose?: CalendarPurpose;
  allowRemove?: boolean;
  quickPicks?: boolean;
  /** Plain calendar: tap a day and close (week strip / time). */
  tapSelect?: boolean;
  /** Full rental calendar with stay shading. */
  rental?: boolean;
  /** Rental: tap a day and close (week strip on Visits). Default false. */
  pickWeek?: boolean;
};

export type CalendarDayCell = {
  type: 'day';
  iso: string;
  day: number;
  label: string;
  isToday: boolean;
  inMonth?: boolean;
  rental?: CalDay;
};

export type CalendarCell = CalendarDayCell;
import { Capacitor } from '@capacitor/core';
import {
  CapacitorCalendar,
  CapacitorCalendarErrorCode,
  type CreateEventWithPromptOptions,
} from '@ebarooni/capacitor-calendar';
import type { VisitDetail } from '../../core/models';
import { visitWhen } from './visits.util';

export type AddVisitToCalendarOutcome = 'opened' | 'denied' | 'failed';

/** Opens the system calendar editor with this visit prefilled (or downloads .ics on web). */
export async function addVisitToDeviceCalendar(v: VisitDetail): Promise<AddVisitToCalendarOutcome> {
  const options = buildCalendarOptions(v);

  if (!Capacitor.isNativePlatform()) {
    try {
      await CapacitorCalendar.createEventWithPrompt({
        ...options,
        autoDownloadIcsFile: true,
      });
      return 'opened';
    } catch {
      return 'failed';
    }
  }

  try {
    const { result } = await CapacitorCalendar.requestWriteOnlyCalendarAccess();
    if (result !== 'granted') return 'denied';
    await CapacitorCalendar.createEventWithPrompt(options);
    return 'opened';
  } catch (err) {
    const code = (err as { code?: string })?.code;
    if (code === CapacitorCalendarErrorCode.PermissionDenied) return 'denied';
    return 'failed';
  }
}

function buildCalendarOptions(v: VisitDetail): CreateEventWithPromptOptions {
  const lines = [visitWhen(v)];
  if (v.notes?.trim()) lines.push(v.notes.trim());

  return {
    title: `${v.visitType.name} — ${v.clientName}`,
    location: v.property?.address ?? undefined,
    description: lines.join('\n\n'),
    startDate: new Date(v.startAt).getTime(),
    endDate: new Date(v.endAt).getTime(),
    isAllDay: !!v.allDay,
  };
}
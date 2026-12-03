import { Injectable, inject } from '@angular/core';
import { CalendarService } from '../calendar/calendar.service';

/** Opens the shared calendar (plain bottom sheet). Resolves yyyy-mm-dd, null when removed, undefined when cancelled. */
@Injectable({ providedIn: 'root' })
export class DatePickerService {
  private readonly calendar = inject(CalendarService);

  async pick(value: string | null | undefined, opts: { allowRemove?: boolean } = {}): Promise<string | null | undefined> {
    return this.calendar.pick({
      value: value ?? null,
      purpose: 'due',
      allowRemove: opts.allowRemove ?? !!value,
      quickPicks: true,
      tapSelect: false,
    });
  }
}
import { Component, EventEmitter, Input, Output } from '@angular/core';
import { CalDay, WEEKDAY_LETTERS, calDayAria, calStayClass } from '../../features/visits/calendar.util';
import type { CalendarCell } from './calendar.types';

/**
 * Shared month grid: round day cells for plain picking or rental stays (diagonals + turnover).
 * Open via CalendarService, not directly.
 */
@Component({
  selector: 'app-manila-calendar-grid',
  template: `
    <div class="manila-cal manila-cal--round">
      @if (weekdays) {
        @for (w of weekdayLetters; track $index) {
          <span class="manila-cal-weekday" aria-hidden="true">{{ w }}</span>
        }
      }
      @if (rentalDays.length) {
        @for (d of rentalDays; track d.date) {
          <button
            type="button"
            class="manila-cal-round-day manila-cal-stay t-body"
            [class]="calStayClass(d)"
            [class.is-today]="d.isToday"
            [class.is-selected]="d.date === selected"
            [attr.aria-label]="calDayAria(d)"
            (click)="pickDay.emit(d)"
          >
            <span class="manila-cal-round-day__num">{{ d.day }}</span>
          </button>
        }
      } @else {
        @for (cell of cells; track cell.iso) {
          <button
            type="button"
            class="manila-cal-round-day t-body"
            [class.is-past]="cell.iso < todayIso"
            [class.is-today]="cell.isToday"
            [class.is-selected]="cell.iso === selected"
            [class.is-other-month]="cell.inMonth === false"
            [attr.aria-label]="cell.label"
            (click)="pickIso.emit(cell.iso)"
          >
            {{ cell.day }}
          </button>
        }
      }
    </div>
  `,
})
export class ManilaCalendarGridComponent {
  @Input() cells: CalendarCell[] = [];
  @Input() rentalDays: CalDay[] = [];
  @Input() selected: string | null = null;
  @Input() weekdays = true;
  @Input() todayIso = '';

  @Output() readonly pickIso = new EventEmitter<string>();
  @Output() readonly pickDay = new EventEmitter<CalDay>();

  readonly weekdayLetters = WEEKDAY_LETTERS;
  readonly calStayClass = calStayClass;
  readonly calDayAria = calDayAria;
}
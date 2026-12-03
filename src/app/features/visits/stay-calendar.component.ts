import { Component, EventEmitter, Input, Output } from '@angular/core';
import { CalDay } from './calendar.util';
import { ManilaCalendarGridComponent } from '../../shared/calendar/manila-calendar-grid.component';

/** Rental month grid (round cells, same shape as the date sheet). Week strip uses app-week-strip. */
@Component({
  selector: 'app-stay-calendar',
  imports: [ManilaCalendarGridComponent],
  template: `
    <app-manila-calendar-grid [rentalDays]="days" [selected]="selected" [weekdays]="weekdays" (pickDay)="pick.emit($event)"></app-manila-calendar-grid>
  `,
})
export class StayCalendarComponent {
  @Input() days: CalDay[] = [];
  @Input() selected: string | null = null;
  /** Show the S M T W T F S row (the month view). */
  @Input() weekdays = true;
  @Output() readonly pick = new EventEmitter<CalDay>();
}
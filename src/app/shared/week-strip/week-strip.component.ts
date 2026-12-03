import { Component, EventEmitter, Input, Output } from '@angular/core';
import { LucideAngularModule } from 'lucide-angular';

/** One column in the shared Harvest-style week strip (Time hours or Visits stay halves). */
export interface WeekStripDay {
  id: string;
  dow: string;
  num: number;
  isToday: boolean;
  isSelected: boolean;
  /** Logged hours (Time). */
  footer?: string;
  /** Rental stay styling on the date circle (Visits). */
  stayClass?: string;
  /** Visit dot under the date (Visits). */
  showDot?: boolean;
  ariaLabel?: string;
}

/** Week nav pill + seven-day strip (Time and Visits Coming up). */
@Component({
  selector: 'app-week-strip',
  imports: [LucideAngularModule],
  template: `
    <div class="manila-week-nav">
      <span class="manila-week-nav__start">
        <button type="button" class="manila-chip manila-chip--outline manila-week-nav__pill" (click)="goToday.emit()">Today</button>
        @if (calendar) {
          <button type="button" class="manila-icon-btn manila-icon-btn--outline" aria-label="Choose a date" (click)="openCalendar.emit()">
            <i-lucide name="calendar-days" [size]="20"></i-lucide>
          </button>
          @if (rangeLabel) {
            <span class="manila-week-nav__range t-caption t-muted" aria-live="polite">{{ rangeLabel }}</span>
          }
        }
      </span>
      <span class="manila-week-nav__arrows">
        <button type="button" class="manila-icon-btn" aria-label="Previous week" (click)="prevWeek.emit()">
          <i-lucide name="chevron-left" [size]="22"></i-lucide>
        </button>
        <button type="button" class="manila-icon-btn" aria-label="Next week" (click)="nextWeek.emit()" [disabled]="nextDisabled">
          <i-lucide name="chevron-right" [size]="22"></i-lucide>
        </button>
      </span>
    </div>

    <div class="manila-week-strip">
      @for (d of days; track d.id) {
        <button
          type="button"
          class="manila-week-strip__day"
          [class.is-today]="d.isToday"
          [class.is-selected]="d.isSelected"
          [attr.aria-label]="d.ariaLabel ?? d.dow + ' ' + d.num"
          (click)="daySelect.emit(d.id)"
        >
          <span class="t-caption manila-week-strip__dow">{{ d.dow }}</span>
          <span class="manila-week-strip__num t-heading manila-cal-stay" [class]="d.stayClass">
            <span class="manila-week-strip__num-digit t-heading">{{ d.num }}</span>
          </span>
          @if (d.footer) {
            <span class="t-caption t-numeric manila-week-strip__footer">{{ d.footer }}</span>
          } @else if (d.showDot) {
            <span class="manila-week-strip__dot" aria-hidden="true"></span>
          }
        </button>
      }
    </div>
  `,
})
export class WeekStripComponent {
  @Input() days: WeekStripDay[] = [];
  /** Time locks the strip at the current week. */
  @Input() nextDisabled = false;
  /** Circle calendar control (date sheet on Time, rental calendar on Visits). */
  @Input() calendar = false;
  /** Week date range beside the calendar button (caption / muted). */
  @Input() rangeLabel = '';

  @Output() readonly goToday = new EventEmitter<void>();
  @Output() readonly openCalendar = new EventEmitter<void>();
  @Output() readonly prevWeek = new EventEmitter<void>();
  @Output() readonly nextWeek = new EventEmitter<void>();
  @Output() readonly daySelect = new EventEmitter<string>();
}
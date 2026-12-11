import { NgTemplateOutlet } from '@angular/common';
import {
  AfterViewInit,
  Component,
  ElementRef,
  EventEmitter,
  Input,
  OnDestroy,
  Output,
  signal,
  viewChild,
} from '@angular/core';
import { createGesture, type Gesture } from '@ionic/core';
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

const FLICK_VELOCITY = 0.32;
const SLIDE_MS = 260;

/** Week nav pill + seven-day strip (Time and Visits Coming up). */
@Component({
  selector: 'app-week-strip',
  imports: [LucideAngularModule, NgTemplateOutlet],
  template: `
    <div class="week-strip-swipe">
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
          <button type="button" class="manila-icon-btn" aria-label="Previous week" (click)="onPrevTap()">
            <i-lucide name="chevron-left" [size]="22"></i-lucide>
          </button>
          <button type="button" class="manila-icon-btn" aria-label="Next week" (click)="onNextTap()" [disabled]="nextDisabled">
            <i-lucide name="chevron-right" [size]="22"></i-lucide>
          </button>
        </span>
      </div>

      <div #stripTrack class="week-strip-track">
        <div
          #stripRow
          class="week-strip-carousel"
          [class.week-strip--slide]="stripSliding()"
          [style.transform]="stripTransform()"
        >
          <div class="manila-week-strip week-strip-pane">
            @for (d of prevDays; track d.id) {
              <ng-container *ngTemplateOutlet="dayCell; context: { $implicit: d }"></ng-container>
            }
          </div>
          <div class="manila-week-strip week-strip-pane">
            @for (d of days; track d.id) {
              <ng-container *ngTemplateOutlet="dayCell; context: { $implicit: d }"></ng-container>
            }
          </div>
          <div class="manila-week-strip week-strip-pane">
            @for (d of nextDays; track d.id) {
              <ng-container *ngTemplateOutlet="dayCell; context: { $implicit: d }"></ng-container>
            }
          </div>
        </div>
      </div>
    </div>

    <ng-template #dayCell let-d>
      <button
        type="button"
        class="manila-week-strip__day"
        [class.is-today]="d.isToday"
        [class.is-selected]="d.isSelected"
        [attr.aria-label]="d.ariaLabel ?? d.dow + ' ' + d.num"
        (click)="onDayTap(d.id)"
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
    </ng-template>
  `,
  styles: [
    `
      .week-strip-track {
        overflow: hidden;
        touch-action: pan-y;
      }

      .week-strip-carousel {
        display: flex;
        width: 300%;
      }

      .week-strip-pane {
        flex: 0 0 33.333%;
        width: 33.333%;
      }

      .week-strip-carousel.week-strip--slide {
        transition: transform 0.26s cubic-bezier(0.17, 0.59, 0.4, 0.77);
      }
    `,
  ],
})
export class WeekStripComponent implements AfterViewInit, OnDestroy {
  private readonly stripTrack = viewChild.required<ElementRef<HTMLElement>>('stripTrack');
  private readonly stripRow = viewChild.required<ElementRef<HTMLElement>>('stripRow');
  private swipeGesture?: Gesture;

  readonly stripOffset = signal(0);
  readonly stripSliding = signal(false);

  private slideBusy = false;
  private dragMoved = false;

  @Input() days: WeekStripDay[] = [];
  @Input() prevDays: WeekStripDay[] = [];
  @Input() nextDays: WeekStripDay[] = [];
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

  stripTransform(): string {
    return `translate3d(${this.stripOffset()}px, 0, 0)`;
  }

  ngAfterViewInit(): void {
    this.snapToRest(false);
    const el = this.stripTrack().nativeElement;
    this.swipeGesture = createGesture({
      el,
      gestureName: 'week-strip',
      direction: 'x',
      threshold: 5,
      gesturePriority: 50,
      canStart: () => !this.slideBusy,
      onStart: () => {
        this.dragMoved = false;
        this.stripSliding.set(false);
      },
      onMove: (detail) => {
        if (Math.abs(detail.deltaX) > 6) this.dragMoved = true;
        this.stripOffset.set(this.offsetForDrag(detail.deltaX));
      },
      onEnd: (detail) => {
        void this.finishDrag(detail.deltaX, detail.velocityX);
      },
    });
    this.swipeGesture.enable(true);
  }

  ngOnDestroy(): void {
    this.swipeGesture?.destroy();
  }

  onPrevTap(): void {
    void this.slideToWeek('prev');
  }

  onNextTap(): void {
    void this.slideToWeek('next');
  }

  onDayTap(id: string): void {
    if (this.dragMoved) return;
    this.daySelect.emit(id);
  }

  private restOffset(): number {
    return -this.trackWidth();
  }

  private offsetForDrag(dx: number): number {
    const w = this.trackWidth();
    const rest = -w;
    let x = rest + dx;
    const min = -2 * w;
    const max = 0;
    if (this.nextDisabled && x < rest) x = rest + (x - rest) * 0.28;
    return Math.max(min, Math.min(max, x));
  }

  private trackWidth(): number {
    return this.stripTrack().nativeElement.clientWidth || 1;
  }

  private resolveSwipe(dx: number, velocityX: number): 'prev' | 'next' | null {
    const width = this.trackWidth();
    const flick = Math.abs(velocityX) > FLICK_VELOCITY;
    const farEnough = Math.abs(dx) > width * 0.2;
    if (!flick && !farEnough) return null;
    if (dx > 0) return 'prev';
    if (dx < 0 && !this.nextDisabled) return 'next';
    return null;
  }

  private async finishDrag(dx: number, velocityX: number): Promise<void> {
    const target = this.resolveSwipe(dx, velocityX);
    if (target) await this.slideToWeek(target);
    else await this.snapToRest(true);
    window.setTimeout(() => (this.dragMoved = false), 0);
  }

  private async snapToRest(animate: boolean): Promise<void> {
    const x = this.restOffset();
    if (animate) {
      this.stripSliding.set(true);
      this.stripOffset.set(x);
      await waitTransition(this.stripRow().nativeElement, SLIDE_MS);
      this.stripSliding.set(false);
    } else {
      this.stripSliding.set(false);
      this.stripOffset.set(x);
    }
  }

  private async slideToWeek(dir: 'prev' | 'next'): Promise<void> {
    if (this.slideBusy) return;
    if (dir === 'next' && this.nextDisabled) {
      await this.snapToRest(true);
      return;
    }
    this.slideBusy = true;
    const w = this.trackWidth();
    const target = dir === 'next' ? -2 * w : 0;

    this.stripSliding.set(true);
    this.stripOffset.set(target);
    await waitTransition(this.stripRow().nativeElement, SLIDE_MS);

    if (dir === 'prev') this.prevWeek.emit();
    else this.nextWeek.emit();

    void this.stripRow().nativeElement.offsetWidth;
    await this.snapToRest(false);
    this.slideBusy = false;
  }
}

function waitTransition(el: HTMLElement, ms: number): Promise<void> {
  return new Promise((resolve) => {
    const finish = (): void => {
      window.clearTimeout(timer);
      resolve();
    };
    const timer = window.setTimeout(finish, ms + 40);
    el.addEventListener('transitionend', finish, { once: true });
  });
}
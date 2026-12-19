import { Component, Input, OnChanges, inject, signal, computed } from '@angular/core';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { IonSpinner } from '@ionic/angular/standalone';
import { LucideAngularModule } from 'lucide-angular';
import { CalendarStay, StaysService } from '../../core/stays.service';
import { Visit } from '../../core/models';
import { VisitsService } from '../../core/visits.service';
import { apiErrorMessage } from '../../shared/initials';
import { CalDay, addDays, calendarDays, dayLabel } from '../visits/calendar.util';
import { clockLabel, visitTime } from '../visits/visits.util';
import { localMonthGrid } from '../../shared/calendar/plain-month.util';
import { StayCalendarComponent } from '../visits/stay-calendar.component';
import { businessDayStart } from '../../core/dates';

/** Full booking month for one property (stays + visits on the grid). */
@Component({
  selector: 'app-property-calendar-panel',
  imports: [LucideAngularModule, StayCalendarComponent, IonSpinner],
  template: `
    <div class="manila-page-pad">
      <div class="manila-calendar-month">
        <button type="button" class="manila-icon-btn" aria-label="Previous month" (click)="shiftMonth(-1)">
          <i-lucide name="chevron-left" [size]="22"></i-lucide>
        </button>
        <span class="t-body">{{ monthTitle() }}</span>
        <button type="button" class="manila-icon-btn" aria-label="Next month" (click)="shiftMonth(1)">
          <i-lucide name="chevron-right" [size]="22"></i-lucide>
        </button>
      </div>

      @if (loading()) {
        <div class="manila-state"><ion-spinner name="crescent"></ion-spinner></div>
      } @else if (error()) {
        <div class="manila-state"><p>{{ error() }}</p></div>
      } @else {
        <app-stay-calendar [days]="rentalDays()" [selected]="selectedDate()" (pick)="onPick($event)"></app-stay-calendar>
        <div class="manila-cal-legend">
          <span class="manila-cal-legend__item">
            <span class="manila-cal-round-day manila-cal-stay manila-cal-legend-swatch l-guest r-guest" aria-hidden="true"></span>
            <span>Guests</span>
          </span>
          <span class="manila-cal-legend__item">
            <span class="manila-cal-round-day manila-cal-stay manila-cal-legend-swatch r-guest" aria-hidden="true"></span>
            <span>Check-in</span>
          </span>
          <span class="manila-cal-legend__item">
            <span class="manila-cal-round-day manila-cal-stay manila-cal-legend-swatch l-guest is-checkout" aria-hidden="true"></span>
            <span>Check-out</span>
          </span>
          <span class="manila-cal-legend__item">
            <span
              class="manila-cal-round-day manila-cal-stay manila-cal-legend-swatch l-guest r-guest is-turn is-checkout"
              aria-hidden="true"
            ></span>
            <span>Turnover</span>
          </span>
          <span class="manila-cal-legend__item">
            <span class="manila-cal-round-day manila-cal-stay manila-cal-legend-swatch l-owner r-owner" aria-hidden="true"></span>
            <span>Owner</span>
          </span>
          <span class="manila-cal-legend__item">
            <span class="manila-cal-round-day manila-cal-stay manila-cal-legend-swatch l-block r-block" aria-hidden="true"></span>
            <span>Blocked</span>
          </span>
        </div>

        @if (selectedDay(); as d) {
          <div class="manila-card manila-card--pad manila-rental-calendar-day">
            <p class="t-body-strong">{{ dayLabel(d.date) }}</p>
            @for (line of dayLines(d); track $index) {
              <p class="t-secondary">{{ line.title }}@if (line.sub) { · {{ line.sub }} }</p>
            }
            @for (v of d.visits; track v.id) {
              <button type="button" class="manila-btn manila-btn--text" (click)="openVisit(v.id)">
                {{ v.visitType.name }} · {{ v.teamMember?.name ?? 'Open' }} ·
                {{ v.allDay ? 'All day' : visitTime(v.startAt, v.timezone) }}
              </button>
            }
            @if (!dayLines(d).length && !d.visits.length) {
              <p class="t-secondary t-muted">Nothing scheduled.</p>
            }
          </div>
        }
      }
    </div>
  `,
})
export class PropertyCalendarPanelComponent implements OnChanges {
  @Input({ required: true }) clientId!: string;

  private readonly stays = inject(StaysService);
  private readonly visits = inject(VisitsService);
  private readonly router = inject(Router);

  readonly dayLabel = dayLabel;
  readonly visitTime = visitTime;

  private readonly viewMonth = signal(new Date());
  readonly selectedDate = signal<string | null>(null);
  readonly staysRows = signal<CalendarStay[]>([]);
  readonly visitRows = signal<Visit[]>([]);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);

  readonly monthTitle = computed(() =>
    this.viewMonth().toLocaleDateString(undefined, { month: 'long', year: 'numeric' }),
  );

  readonly rentalDays = computed(() => {
    const monthKey = this.monthKey();
    return calendarDays(
      localMonthGrid(this.viewMonth()),
      this.staysRows(),
      this.visitRows().filter((v) => v.status !== 'CANCELLED'),
      monthKey,
    );
  });

  readonly selectedDay = computed(() => this.rentalDays().find((d) => d.date === this.selectedDate()) ?? null);

  ngOnChanges(): void {
    if (this.clientId) void this.loadMonth();
  }

  shiftMonth(n: number): void {
    const m = this.viewMonth();
    this.viewMonth.set(new Date(m.getFullYear(), m.getMonth() + n, 1));
    this.selectedDate.set(null);
    void this.loadMonth();
  }

  onPick(d: CalDay): void {
    this.selectedDate.set(d.date);
  }

  openVisit(id: string): void {
    void this.router.navigate(['/tabs/visits', id]);
  }

  dayLines(d: CalDay): { title: string; sub?: string }[] {
    const kindName = { GUEST: 'Guests', OWNER: 'Owner stay', BLOCK: 'Blocked', WORK_ORDER: 'Work order' } as const;
    const lines: { title: string; sub?: string }[] = [];
    for (const s of this.staysRows().filter((x) => x.status === 'BOOKED')) {
      const party = s.adults != null || s.children != null ? `${(s.adults ?? 0) + (s.children ?? 0)} guests` : '';
      const who = s.guestName?.trim() ? s.guestName.trim() : undefined;
      if (s.departure === d.date) {
        lines.push({ title: `${kindName[s.kind]} check out`, sub: clockLabel(s.checkOutTime) });
      }
      if (s.arrival === d.date) {
        lines.push({
          title: `${kindName[s.kind]} check in`,
          sub: [who, clockLabel(s.checkInTime), party].filter(Boolean).join(' · '),
        });
      }
      if (s.arrival < d.date && s.departure > d.date) {
        lines.push({
          title: s.kind === 'BLOCK' || s.kind === 'WORK_ORDER' ? kindName[s.kind] : `${kindName[s.kind]} staying`,
          sub: who ?? `Until ${dayLabel(s.departure)}`,
        });
      }
    }
    return lines;
  }

  private monthKey(): string {
    const d = this.viewMonth();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  }

  private async loadMonth(): Promise<void> {
    const grid = localMonthGrid(this.viewMonth());
    const from = grid[0];
    const to = grid[grid.length - 1];
    this.loading.set(true);
    try {
      const [stays, visits] = await Promise.all([
        firstValueFrom(this.stays.list(from, to, this.clientId)),
        firstValueFrom(
          this.visits.list(businessDayStart(from), businessDayStart(addDays(to, 1)), this.clientId),
        ),
      ]);
      this.staysRows.set(stays);
      this.visitRows.set(visits);
      this.error.set(null);
    } catch (err) {
      this.error.set(apiErrorMessage(err, 'the calendar'));
    } finally {
      this.loading.set(false);
    }
  }
}
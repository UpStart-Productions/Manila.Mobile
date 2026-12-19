import { Component, Input, OnInit, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { IonSpinner, ModalController } from '@ionic/angular/standalone';
import { LucideAngularModule } from 'lucide-angular';
import { PickerFieldComponent } from '../sheets/picker-field.component';
import { PickOption } from '../sheets/picker-sheet.component';
import { AuthService } from '../../core/auth.service';
import { Visit } from '../../core/models';
import { apiErrorMessage } from '../initials';
import { CalendarStay, StaysService } from '../../core/stays.service';
import { VisitsService } from '../../core/visits.service';
import { CalDay, addDays, calendarDays, dayLabel, todayKey } from '../../features/visits/calendar.util';
import { clockLabel, visitTime } from '../../features/visits/visits.util';
import { isoDate, parseIso } from './calendar-dates';
import type { CalendarPurpose } from './calendar.types';
import { dueDateQuickPicks, localMonthGrid, plainMonthCells } from './plain-month.util';
import { ManilaCalendarGridComponent } from './manila-calendar-grid.component';
import { businessDayStart } from '../../core/dates';

/** One bottom-sheet calendar: plain dates or rental bookings (inputs control the extras). */
@Component({
  selector: 'app-manila-calendar-sheet',
  imports: [LucideAngularModule, PickerFieldComponent, IonSpinner, ManilaCalendarGridComponent],
  template: `
    <div class="manila-calendar-sheet">
      <div class="manila-sheet-actions top">
        <button type="button" class="manila-btn manila-btn--text" (click)="cancel()">Cancel</button>
      </div>

      @if (rental && properties().length > 1) {
        <app-picker-field label="Property" [options]="propertyOptions()" [value]="propertyId()" (valueChange)="propertyId.set($event)"></app-picker-field>
      }

      @if (showQuick()) {
        <div class="manila-calendar-quick">
          @for (q of quick; track q.label) {
            <button type="button" class="manila-btn" [class.is-on]="selectedIso() === q.value" (click)="choosePlain(q.value)">{{ q.label }}</button>
          }
        </div>
      }

      <div class="manila-calendar-month" (touchstart)="swipeStart($event)" (touchend)="swipeEnd($event)">
        <button type="button" class="manila-icon-btn" aria-label="Previous month" (click)="shiftMonth(-1)"><i-lucide name="chevron-left" [size]="22"></i-lucide></button>
        <span class="t-body">{{ monthTitle() }}</span>
        <button type="button" class="manila-icon-btn" aria-label="Next month" (click)="shiftMonth(1)"><i-lucide name="chevron-right" [size]="22"></i-lucide></button>
      </div>

      @if (rental && loading()) {
        <div class="manila-state"><ion-spinner name="crescent"></ion-spinner></div>
      } @else if (rental && error()) {
        <div class="manila-state"><p>{{ error() }}</p></div>
      } @else if (rental) {
        <app-manila-calendar-grid [rentalDays]="rentalDays()" [selected]="selectedIso()" (pickDay)="onRentalPick($event)"></app-manila-calendar-grid>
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
      } @else {
        <app-manila-calendar-grid [cells]="plainCells()" [selected]="selectedIso()" [todayIso]="todayIso" (pickIso)="choosePlain($event)"></app-manila-calendar-grid>
      }

      @if (showFooter()) {
        <div class="manila-calendar-footer">
          @if (allowRemove) {
            <button type="button" class="manila-btn" (click)="remove()">Remove date</button>
          }
          <button type="button" class="manila-btn manila-btn--primary" [disabled]="!selectedIso()" (click)="done()">Done</button>
        </div>
      }

      @if (rental && !pickWeek && selectedRentalDay(); as d) {
        <div class="manila-rental-calendar-day">
          <p class="t-body-strong">{{ dayLabel(d.date) }}</p>
          @for (line of dayLines(); track $index) {
            <p class="t-secondary">{{ line.title }}@if (line.sub) { · {{ line.sub }} }</p>
          }
          @for (v of d.visits; track v.id) {
            <button type="button" class="manila-btn manila-btn--text" (click)="openVisit(v.id)">
              {{ v.visitType.name }} · Yours · {{ v.allDay ? 'Sometime this day' : visitTime(v.startAt, v.timezone) }}
            </button>
          }
          @if (!dayLines().length && !d.visits.length) {
            <p class="t-secondary t-muted">Nothing booked.</p>
          }
        </div>
      }
    </div>
  `,
  styles: [
    `
      /* Layout-only: scroll + cancel row; grid/legend in theme. */
      .manila-calendar-sheet {
        padding: var(--space-3) var(--space-5) calc(var(--space-4) + var(--ion-safe-area-bottom, 0px));
        max-height: 90vh;
        overflow-y: auto;
      }
      .top {
        justify-content: flex-start;
        margin: 0 0 var(--space-3) calc(-1 * var(--space-2));
      }
    `,
  ],
})
export class ManilaCalendarSheet implements OnInit {
  /** Bookings: stays, legend, optional day detail. */
  @Input() rental = false;
  /** Rental: tap a day and close (week strip). */
  @Input() pickWeek = false;

  @Input() value: string | null = null;
  @Input() purpose: CalendarPurpose = 'due';
  @Input() allowRemove = false;
  @Input() quickPicks = true;
  @Input() tapSelect = false;

  private readonly modal = inject(ModalController);
  private readonly staysService = inject(StaysService);
  private readonly visitsService = inject(VisitsService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  readonly todayIso = isoDate(new Date());
  readonly dayLabel = dayLabel;
  readonly visitTime = visitTime;

  /** Visible month (local), shared by plain and rental. */
  private readonly viewMonth = signal(new Date());
  readonly selectedIso = signal<string | null>(null);

  readonly stays = signal<CalendarStay[]>([]);
  readonly visits = signal<Visit[]>([]);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  readonly propertyId = signal('');
  private touchX = 0;

  readonly quick = dueDateQuickPicks();
  readonly showQuick = computed(() => !this.rental && this.purpose === 'due' && this.quickPicks);
  readonly showFooter = computed(() => !this.rental && this.purpose === 'due' && !this.tapSelect);

  readonly monthTitle = computed(() => this.viewMonth().toLocaleDateString(undefined, { month: 'long', year: 'numeric' }));
  readonly plainCells = computed(() => plainMonthCells(this.viewMonth(), this.todayIso));

  readonly properties = computed(() => {
    const map = new Map<string, string>();
    for (const s of this.stays()) map.set(s.clientId, s.clientName);
    for (const v of this.visits()) map.set(v.clientId, v.clientName);
    return [...map.entries()].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name));
  });
  readonly propertyOptions = computed<PickOption[]>(() => this.properties().map((p) => ({ id: p.id, label: p.name })));
  private readonly currentProperty = computed(() => this.propertyId() || this.properties()[0]?.id || '');

  readonly rentalDays = computed(() => {
    if (!this.rental) return [];
    const monthKey = this.monthKey();
    const id = this.currentProperty();
    const me = this.auth.currentUser()?.id;
    return calendarDays(
      localMonthGrid(this.viewMonth()),
      this.stays().filter((s) => s.clientId === id),
      this.visits().filter((v) => v.clientId === id && v.teamMember?.id === me && v.status !== 'CANCELLED'),
      monthKey,
    );
  });

  readonly selectedRentalDay = computed<CalDay | null>(() => this.rentalDays().find((d) => d.date === this.selectedIso()) ?? null);

  readonly dayLines = computed(() => {
    const date = this.selectedIso();
    if (!date || !this.rental) return [];
    const id = this.currentProperty();
    const kindName = {
      GUEST: 'Guests',
      OWNER: 'Owner stay',
      BLOCK: 'Blocked',
      WORK_ORDER: 'Work order',
    } as const;
    const lines: { title: string; sub?: string }[] = [];
    for (const s of this.stays().filter((x) => x.clientId === id && x.status === 'BOOKED')) {
      const party = s.adults != null || s.children != null ? `${(s.adults ?? 0) + (s.children ?? 0)} guests` : '';
      if (s.departure === date) lines.push({ title: `${kindName[s.kind]} check out`, sub: clockLabel(s.checkOutTime) });
      if (s.arrival === date) lines.push({ title: `${kindName[s.kind]} check in`, sub: [clockLabel(s.checkInTime), party].filter(Boolean).join(' · ') });
      if (s.arrival < date && s.departure > date) lines.push({ title: s.kind === 'BLOCK' ? 'Blocked' : `${kindName[s.kind]} staying`, sub: `Until ${dayLabel(s.departure)}` });
    }
    return lines;
  });

  ngOnInit(): void {
    const start = this.value ? parseIso(this.value) : new Date();
    this.selectedIso.set(this.rental ? (this.value?.slice(0, 10) ?? todayKey()) : this.value ? this.value.slice(0, 10) : null);
    this.viewMonth.set(new Date(start.getFullYear(), start.getMonth(), 1));
    if (this.rental) void this.loadRental();
  }

  private monthKey(): string {
    const d = this.viewMonth();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    return `${d.getFullYear()}-${m}`;
  }

  shiftMonth(n: number): void {
    const m = this.viewMonth();
    this.viewMonth.set(new Date(m.getFullYear(), m.getMonth() + n, 1));
    if (this.rental) {
      this.selectedIso.set(null);
      void this.loadRental();
    }
  }

  choosePlain(iso: string): void {
    this.selectedIso.set(iso);
    const d = parseIso(iso);
    this.viewMonth.set(new Date(d.getFullYear(), d.getMonth(), 1));
    if (this.tapSelect) {
      void this.modal.dismiss({ value: iso }, 'select');
    }
  }

  onRentalPick(d: CalDay): void {
    if (this.pickWeek) {
      void this.modal.dismiss({ date: d.date }, 'pick');
      return;
    }
    this.selectedIso.set(d.date);
    this.viewMonth.set(new Date(parseIso(d.date).getFullYear(), parseIso(d.date).getMonth(), 1));
  }

  done(): void {
    void this.modal.dismiss({ value: this.selectedIso() }, 'select');
  }

  remove(): void {
    void this.modal.dismiss({ value: null }, 'select');
  }

  cancel(): void {
    void this.modal.dismiss(null, 'cancel');
  }

  async openVisit(id: string): Promise<void> {
    await this.modal.dismiss();
    await this.router.navigate(['/tabs/visits', id]);
  }

  swipeStart(e: TouchEvent): void {
    if (!this.rental) return;
    this.touchX = e.touches[0]?.clientX ?? 0;
  }

  swipeEnd(e: TouchEvent): void {
    if (!this.rental) return;
    const dx = (e.changedTouches[0]?.clientX ?? 0) - this.touchX;
    if (Math.abs(dx) > 60) this.shiftMonth(dx < 0 ? 1 : -1);
  }

  private async loadRental(): Promise<void> {
    const grid = localMonthGrid(this.viewMonth());
    const from = grid[0];
    const to = grid[grid.length - 1];
    this.loading.set(true);
    try {
      const [stays, visits] = await Promise.all([
        firstValueFrom(this.staysService.list(from, to)),
        firstValueFrom(this.visitsService.list(businessDayStart(from), businessDayStart(addDays(to, 1)))),
      ]);
      this.stays.set(stays);
      this.visits.set(visits);
      this.error.set(null);
    } catch (err) {
      this.error.set(apiErrorMessage(err, 'the calendar'));
    } finally {
      this.loading.set(false);
    }
  }
}
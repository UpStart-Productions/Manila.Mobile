import { Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import {
  AlertController,
  IonButton,
  IonContent,
  IonIcon,
  IonItem,
  IonItemOption,
  IonItemOptions,
  IonItemSliding,
  IonLabel,
  IonList,
  IonRefresher,
  IonRefresherContent,
  ModalController,
  RefresherCustomEvent,
  ToastController,
  ViewWillEnter,
} from '@ionic/angular/standalone';
import { LucideAngularModule } from 'lucide-angular';
import { MainHeaderComponent } from '../../shared/main-header.component';
import { MenuItem } from '../../core/overlays.service';
import { TimerService } from '../../core/timer.service';
import { AuthService } from '../../core/auth.service';
import { TimeEntry } from '../../core/models';
import {
  TimeEntriesService,
  addDays,
  entryMinutes,
  formatElapsed,
  formatMinutes,
  sameDay,
  startOfWeek,
} from '../../core/time-entries.service';
import { apiErrorMessage } from '../../shared/initials';
import { TimeEntrySheet } from './time-entry.sheet';
import { blurOnClose, bottomSheet } from '../../shared/sheets/bottom-sheet';
import { SkeletonListComponent } from '../../shared/skeleton-list.component';
import { CalendarService } from '../../shared/calendar/calendar.service';
import { WeekStripComponent } from '../../shared/week-strip/week-strip.component';
import { isoToDate, localIsoDate, weekRangeLabel } from '../../shared/week-strip/week-strip.util';
import { richContentPlain } from '../../shared/rich-text/rich-content.util';
import { fadeOutSlidingRow, slidingFromEvent } from '../../shared/swipe-remove';

/** Time, Harvest style: a week strip to move through weeks and days, that day's entries, and + to add time. */
@Component({
  selector: 'app-time',
  templateUrl: 'time.page.html',
  styleUrls: ['time.page.scss'],
  imports: [
    SkeletonListComponent,
    WeekStripComponent,
    LucideAngularModule,
    MainHeaderComponent,
    IonContent,
    IonRefresher,
    IonRefresherContent,
    IonButton,
    IonList,
    IonItemSliding,
    IonItem,
    IonLabel,
    IonItemOptions,
    IonItemOption,
    IonIcon,
  ],
})
export class TimePage implements ViewWillEnter {
  readonly timer = inject(TimerService);
  private readonly entriesService = inject(TimeEntriesService);
  private readonly auth = inject(AuthService);
  private readonly modals = inject(ModalController);
  private readonly toasts = inject(ToastController);
  private readonly alerts = inject(AlertController);
  private readonly calendar = inject(CalendarService);
  readonly router = inject(Router);

  readonly formatMinutes = formatMinutes;
  readonly entryNote = richContentPlain;
  readonly weekStart = signal(startOfWeek());
  readonly selected = signal(today());
  readonly entries = signal<TimeEntry[]>([]);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);

  readonly menu: MenuItem[] = [
    { label: 'Add time', handler: () => this.add() },
    { label: 'Reports', handler: () => void this.router.navigate(['/tabs/time/reports']) },
    { label: 'Go to today', handler: () => this.goToday() },
  ];

  readonly days = computed(() => {
    const now = this.timer.now();
    return Array.from({ length: 7 }, (_, i) => {
      const date = addDays(this.weekStart(), i);
      const total = this.entries()
        .filter((e) => sameDay(new Date(e.startedAt), date))
        .reduce((s, e) => s + entryMinutes(e, now), 0);
      return {
        date,
        dow: date.toLocaleDateString(undefined, { weekday: 'short' }).toUpperCase(),
        num: date.getDate(),
        total,
        isToday: sameDay(date, new Date()),
        isSelected: sameDay(date, this.selected()),
      };
    });
  });

  readonly isThisWeek = computed(() => sameDay(this.weekStart(), startOfWeek()));
  readonly stripWeekRange = computed(() => weekRangeLabel(localIsoDate(this.weekStart())));

  readonly dayEntries = computed(() =>
    this.entries()
      .filter((e) => sameDay(new Date(e.startedAt), this.selected()))
      .sort((a, b) => a.startedAt.localeCompare(b.startedAt)),
  );

  readonly dayTotal = computed(() => {
    const now = this.timer.now();
    return this.dayEntries().reduce((s, e) => s + entryMinutes(e, now), 0);
  });

  readonly stripDays = computed(() => this.stripDaysForWeek(this.weekStart()));
  readonly stripPrevDays = computed(() => this.stripDaysForWeek(addDays(this.weekStart(), -7)));
  readonly stripNextDays = computed(() => this.stripDaysForWeek(addDays(this.weekStart(), 7)));

  private stripDaysForWeek(weekStart: Date) {
    const now = this.timer.now();
    return Array.from({ length: 7 }, (_, i) => {
      const date = addDays(weekStart, i);
      const total = this.entries()
        .filter((e) => sameDay(new Date(e.startedAt), date))
        .reduce((s, e) => s + entryMinutes(e, now), 0);
      return {
        id: localIsoDate(date),
        dow: date.toLocaleDateString(undefined, { weekday: 'short' }).toUpperCase(),
        num: date.getDate(),
        isToday: sameDay(date, new Date()),
        isSelected: sameDay(date, this.selected()),
        footer: formatMinutes(total),
      };
    });
  }

  readonly weekTotal = computed(() => this.days().reduce((s, d) => s + d.total, 0));
  readonly weekBillable = computed(() => {
    const now = this.timer.now();
    return this.entries()
      .filter((e) => e.isBillable)
      .reduce((s, e) => s + entryMinutes(e, now), 0);
  });

  /** "Today: Tuesday, Apr 5" (Harvest's date pill). */
  readonly dayPill = computed(() => {
    const d = this.selected();
    const label = d.toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' });
    if (sameDay(d, new Date())) return `Today: ${label}`;
    if (sameDay(d, addDays(today(), -1))) return `Yesterday: ${label}`;
    return label;
  });

  /** Running timer on the selected day only (same calendar day as startedAt), if the list has not caught up yet. */
  readonly runningOnSelectedDay = computed(() => {
    const r = this.timer.running();
    if (!r || !sameDay(new Date(r.startedAt), this.selected())) return null;
    return this.dayEntries().some((e) => e.id === r.id) ? null : r;
  });

  readonly selectedLabel = computed(() => {
    const d = this.selected();
    if (sameDay(d, new Date())) return 'Today';
    if (sameDay(d, addDays(today(), -1))) return 'Yesterday';
    return d.toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' });
  });

  ionViewWillEnter(): void {
    void this.load();
  }

  async refresh(event: RefresherCustomEvent): Promise<void> {
    await this.load();
    await event.target.complete();
  }

  shiftWeek(n: number): void {
    const start = addDays(this.weekStart(), n * 7);
    this.weekStart.set(start);
    // Keep the same weekday selected, but never a day after today.
    const day = addDays(this.selected(), n * 7);
    this.selected.set(day > today() ? (sameDay(start, startOfWeek()) ? today() : start) : day);
    void this.load(true);
  }

  goToday(): void {
    const thisWeek = startOfWeek();
    const moved = !sameDay(thisWeek, this.weekStart());
    this.weekStart.set(thisWeek);
    this.selected.set(today());
    if (moved) void this.load(true);
  }

  select(date: Date): void {
    this.selected.set(date);
  }

  selectDay(id: string): void {
    this.select(isoToDate(id));
  }

  async pickWeekFromCalendar(): Promise<void> {
    const value = await this.calendar.pick({
      value: localIsoDate(this.selected()),
      purpose: 'week',
      quickPicks: false,
      allowRemove: false,
      tapSelect: true,
    });
    if (!value) return;
    const d = isoToDate(value);
    const start = startOfWeek(d);
    const moved = !sameDay(start, this.weekStart());
    this.weekStart.set(start);
    this.selected.set(d > today() ? (sameDay(start, startOfWeek()) ? today() : start) : d);
    if (moved) void this.load(true);
  }

  /** Swipe across the day list to move a day back or forward. */
  private touchX = 0;
  onTouchStart(e: TouchEvent): void {
    this.touchX = e.touches[0]?.clientX ?? 0;
  }
  onTouchEnd(e: TouchEvent): void {
    const dx = (e.changedTouches[0]?.clientX ?? 0) - this.touchX;
    if (Math.abs(dx) < 70) return;
    this.stepDay(dx < 0 ? 1 : -1);
  }

  stepDay(n: number): void {
    const next = addDays(this.selected(), n);
    const start = startOfWeek(next);
    this.selected.set(next);
    if (!sameDay(start, this.weekStart())) {
      this.weekStart.set(start);
      void this.load(true);
    }
  }

  minutes(e: TimeEntry): number {
    return entryMinutes(e, this.timer.now());
  }

  elapsed(e: TimeEntry): string {
    return formatElapsed(e.startedAt, this.timer.now());
  }

  async add(): Promise<void> {
    await this.openSheet({ day: this.selected() });
  }

  async edit(e: TimeEntry): Promise<void> {
    await this.openSheet({ day: new Date(e.startedAt), entry: e });
  }

  async swipeDeleteEntry(e: TimeEntry, event: Event): Promise<void> {
    event.stopPropagation();
    const sliding = slidingFromEvent(event);
    const alert = await this.alerts.create({
      header: 'Delete this entry?',
      buttons: [
        { text: 'Cancel', role: 'cancel' },
        { text: 'Delete', role: 'destructive' },
      ],
    });
    await alert.present();
    const { role } = await alert.onDidDismiss();
    if (role !== 'destructive') {
      await sliding?.close().catch(() => undefined);
      return;
    }
    await fadeOutSlidingRow(sliding);
    const snapshot = this.entries();
    this.entries.update((list) => list.filter((x) => x.id !== e.id));
    try {
      await firstValueFrom(this.entriesService.remove(e.id));
      if (!e.stoppedAt) await this.timer.refresh();
    } catch {
      this.entries.set(snapshot);
      await this.toast('That entry could not be deleted.');
    }
  }

  async stop(event?: Event): Promise<void> {
    event?.stopPropagation();
    try {
      const entry = await this.timer.stop();
      if (entry) await this.openSheet({ day: new Date(entry.startedAt), entry });
      else await this.load();
    } catch {
      await this.toast('The timer did not stop. Try again.');
    }
  }

  /** ▶ on an entry: Harvest's "start again" (new running entry today with the same project and notes). */
  async resume(e: TimeEntry, event: Event): Promise<void> {
    event.stopPropagation();
    if (this.timer.isRunning()) {
      await this.toast('Stop the running timer first.');
      return;
    }
    try {
      await this.timer.restart(e.id);
      this.goToday();
      await this.load();
    } catch (err) {
      await this.toast((err as { error?: { message?: string } })?.error?.message ?? 'That did not start.');
    }
  }

  private async openSheet(props: { day: Date; entry?: TimeEntry }): Promise<void> {
    const modal = await this.modals.create({
      component: TimeEntrySheet,
      componentProps: props,
      keyboardClose: false,
      ...bottomSheet({ height: 1 }),
    });
    blurOnClose(modal);
    await modal.present();
    const { role } = await modal.onDidDismiss();
    if (role === 'saved') await this.load();
  }

  private async load(showLoading = false): Promise<void> {
    if (showLoading) this.loading.set(true);
    const start = this.weekStart();
    try {
      const userId = this.auth.currentUser()?.id;
      const list = await firstValueFrom(
        this.entriesService.list({
          userId,
          from: addDays(start, -7).toISOString(),
          to: addDays(start, 14).toISOString(),
        }),
      );
      if (!sameDay(start, this.weekStart())) return; // a newer week was requested meanwhile
      this.entries.set(list);
      void this.timer.refresh();
      this.error.set(null);
    } catch (err) {
      this.error.set(apiErrorMessage(err, 'your time'));
    } finally {
      this.loading.set(false);
    }
  }

  private async toast(message: string): Promise<void> {
    const t = await this.toasts.create({ message, duration: 2200, position: 'top' });
    await t.present();
  }
}

function today(): Date {
  const d = new Date();
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

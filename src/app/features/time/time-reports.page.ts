import { Component, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { IonContent, IonSegment, IonSegmentButton, IonLabel } from '@ionic/angular/standalone';
import { Browser } from '@capacitor/browser';
import { LucideAngularModule } from 'lucide-angular';
import { DetailHeaderComponent } from '../../shared/detail-header.component';
import { AuthService } from '../../core/auth.service';
import { TimeEntry } from '../../core/models';
import { MenuItem } from '../../core/overlays.service';
import { TimeEntriesService, addDays, entryMinutes, formatMinutes, startOfWeek } from '../../core/time-entries.service';
import { WEB_APP_URL } from '../../core/record-links';
import { apiErrorMessage } from '../../shared/initials';

type Range = 'week' | 'lastweek' | 'month' | 'lastmonth';

interface Row {
  key: string;
  label: string;
  sub?: string;
  minutes: number;
  billable: number;
}

/** Harvest-style time report for a range: total, billable split, and breakdowns by account, project and task. */
@Component({
  selector: 'app-time-reports',
  imports: [LucideAngularModule, DetailHeaderComponent, IonContent, IonSegment, IonSegmentButton, IonLabel],
  template: `
    <app-detail-header backHref="/tabs/time" title="Time reports" [menu]="menu"></app-detail-header>
    <ion-content class="manila-list-content">
      <div class="seg">
        <ion-segment [value]="range()" (ionChange)="setRange($any($event).detail.value)" [scrollable]="true">
          <ion-segment-button value="week"><ion-label>This week</ion-label></ion-segment-button>
          <ion-segment-button value="lastweek"><ion-label>Last week</ion-label></ion-segment-button>
          <ion-segment-button value="month"><ion-label>This month</ion-label></ion-segment-button>
          <ion-segment-button value="lastmonth"><ion-label>Last month</ion-label></ion-segment-button>
        </ion-segment>
      </div>
      <p class="range-label">{{ rangeLabel() }}</p>

      @if (error()) {
        <div class="manila-state"><p>{{ error() }}</p></div>
      } @else {
        <div class="totals">
          <div class="big">
            <span class="num">{{ loading() ? '–' : fmt(total()) }}</span>
            <span class="lbl">Total hours</span>
          </div>
          <div>
            <span class="num">{{ loading() ? '–' : fmt(billable()) }}</span>
            <span class="lbl">Billable</span>
          </div>
          <div>
            <span class="num">{{ loading() ? '–' : fmt(total() - billable()) }}</span>
            <span class="lbl">Non-billable</span>
          </div>
        </div>
        @if (total() > 0) {
          <div class="split" [attr.aria-label]="billablePct() + '% billable'">
            <span class="split-b" [style.width.%]="billablePct()"></span>
          </div>
          <p class="split-note">{{ billablePct() }}% billable · {{ fmt(dailyAverage()) }} per day worked</p>
        }

        <div class="seg small">
          <ion-segment [value]="groupBy()" (ionChange)="groupBy.set($any($event).detail.value)">
            <ion-segment-button value="account"><ion-label>Accounts</ion-label></ion-segment-button>
            <ion-segment-button value="project"><ion-label>Projects</ion-label></ion-segment-button>
            <ion-segment-button value="task"><ion-label>Tasks</ion-label></ion-segment-button>
          </ion-segment>
        </div>

        @if (!loading() && !rows().length) {
          <div class="manila-state"><p>No time in this range.</p></div>
        } @else {
          <div class="manila-card">
            @for (r of rows(); track r.key) {
              <div class="row">
                <div class="row-top">
                  <span class="row-text">
                    <span class="row-label">{{ r.label }}</span>
                    @if (r.sub) { <span class="row-sub">{{ r.sub }}</span> }
                  </span>
                  <span class="row-hours">{{ fmt(r.minutes) }}</span>
                </div>
                <div class="bar"><span class="bar-b" [style.width.%]="pct(r.billable)"></span><span class="bar-n" [style.width.%]="pct(r.minutes - r.billable)"></span></div>
              </div>
            }
          </div>
          <p class="legend"><span class="key b"></span>Billable <span class="key n"></span>Non-billable</p>
        }
      }
    </ion-content>
  `,
  styles: [
    `
      .seg {
        padding: 0.25rem 1rem 0;
      }
      .seg.small {
        padding-top: 1.25rem;
        padding-bottom: 0.5rem;
      }
      .range-label {
        margin: 0.5rem 1.25rem 0;
        font-size: 0.875rem;
        color: var(--manila-text-muted);
      }
      .totals {
        display: grid;
        grid-template-columns: 1.3fr 1fr 1fr;
        gap: 0.5rem;
        margin: 0.75rem 1rem 0;
      }
      .totals div {
        display: flex;
        flex-direction: column;
        padding: 0.75rem;
        border-radius: 1rem;
        background: #ffffff;
        border: 1px solid var(--manila-border);
      }
      .totals .big {
        background: var(--manila-navy);
        border-color: transparent;
        color: #ffffff;
      }
      .num {
        font-size: 1.375rem;
        font-weight: 700;
        font-variant-numeric: tabular-nums;
        color: var(--manila-navy);
      }
      .big .num,
      .big .lbl {
        color: #ffffff;
      }
      .lbl {
        font-size: 0.75rem;
        color: var(--manila-text-muted);
      }
      .split {
        display: flex;
        height: 0.5rem;
        margin: 0.875rem 1rem 0;
        border-radius: 999px;
        background: #dfe7ee;
        overflow: hidden;
      }
      .split-b {
        background: var(--manila-ocean);
      }
      .split-note {
        margin: 0.375rem 1.25rem 0;
        font-size: 0.8125rem;
        color: var(--manila-text-muted);
      }
      .row {
        padding: 0.75rem 1rem;
        border-bottom: 1px solid var(--manila-border);
      }
      .row:last-child {
        border-bottom: 0;
      }
      .row-top {
        display: flex;
        justify-content: space-between;
        gap: 0.75rem;
      }
      .row-text {
        display: flex;
        flex-direction: column;
        min-width: 0;
      }
      .row-label {
        font-weight: 600;
        color: var(--manila-navy);
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .row-sub {
        font-size: 0.8125rem;
        color: var(--manila-text-muted);
      }
      .row-hours {
        font-weight: 700;
        font-variant-numeric: tabular-nums;
        color: var(--manila-navy);
      }
      .bar {
        display: flex;
        height: 0.375rem;
        margin-top: 0.5rem;
        border-radius: 999px;
        background: #eef2f5;
        overflow: hidden;
      }
      .bar-b {
        background: var(--manila-ocean);
      }
      .bar-n {
        background: #b9c7d3;
      }
      .legend {
        display: flex;
        align-items: center;
        gap: 0.375rem;
        margin: 0 1.25rem;
        font-size: 0.75rem;
        color: var(--manila-text-muted);
      }
      .key {
        display: inline-block;
        width: 0.625rem;
        height: 0.625rem;
        border-radius: 0.125rem;
        margin-left: 0.5rem;
      }
      .key.b {
        background: var(--manila-ocean);
        margin-left: 0;
      }
      .key.n {
        background: #b9c7d3;
      }
    `,
  ],
})
export class TimeReportsPage {
  private readonly entriesService = inject(TimeEntriesService);
  private readonly auth = inject(AuthService);

  readonly range = signal<Range>('week');
  readonly groupBy = signal<'account' | 'project' | 'task'>('account');
  readonly entries = signal<TimeEntry[]>([]);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);

  readonly menu: MenuItem[] = [{ label: 'Full reports on the web', handler: () => Browser.open({ url: `${WEB_APP_URL}/reports` }) }];

  readonly bounds = computed(() => rangeBounds(this.range()));
  readonly rangeLabel = computed(() => {
    const { from, to } = this.bounds();
    const last = addDays(to, -1);
    const f = (d: Date, withYear = false) =>
      d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', ...(withYear ? { year: 'numeric' } : {}) });
    return `${f(from)} – ${f(last, true)}`;
  });

  readonly total = computed(() => this.entries().reduce((s, e) => s + entryMinutes(e), 0));
  readonly billable = computed(() => this.entries().filter((e) => e.isBillable).reduce((s, e) => s + entryMinutes(e), 0));
  readonly billablePct = computed(() => (this.total() ? Math.round((this.billable() / this.total()) * 100) : 0));
  readonly dailyAverage = computed(() => {
    const days = new Set(this.entries().map((e) => new Date(e.startedAt).toDateString())).size;
    return days ? this.total() / days : 0;
  });

  readonly rows = computed<Row[]>(() => {
    const by = this.groupBy();
    const map = new Map<string, Row>();
    for (const e of this.entries()) {
      const account = e.project?.client ?? e.client ?? null;
      let key: string;
      let label: string;
      let sub: string | undefined;
      if (by === 'account') {
        key = account?.id ?? 'none';
        label = account?.name ?? 'No account';
      } else if (by === 'project') {
        key = e.project?.id ?? 'none';
        label = e.project?.name ?? 'No project';
        sub = account?.name;
      } else {
        const task = e.projectTask?.name ?? e.task?.name ?? null;
        key = task ? `${task}` : 'none';
        label = task ?? 'No task';
      }
      const m = entryMinutes(e);
      const row = map.get(key) ?? { key, label, sub, minutes: 0, billable: 0 };
      row.minutes += m;
      if (e.isBillable) row.billable += m;
      map.set(key, row);
    }
    return [...map.values()].sort((a, b) => b.minutes - a.minutes);
  });

  constructor() {
    void this.load();
  }

  setRange(r: Range): void {
    this.range.set(r);
    void this.load();
  }

  fmt(min: number): string {
    return formatMinutes(Math.round(min));
  }

  pct(min: number): number {
    const max = this.rows()[0]?.minutes ?? 0;
    return max ? (min / max) * 100 : 0;
  }

  private async load(): Promise<void> {
    this.loading.set(true);
    const { from, to } = this.bounds();
    try {
      const list = await firstValueFrom(
        this.entriesService.list({ userId: this.auth.currentUser()?.id, from: from.toISOString(), to: to.toISOString() }),
      );
      this.entries.set(list);
      this.error.set(null);
    } catch (err) {
      this.error.set(apiErrorMessage(err, 'this report'));
    } finally {
      this.loading.set(false);
    }
  }
}

function rangeBounds(r: Range): { from: Date; to: Date } {
  const now = new Date();
  switch (r) {
    case 'lastweek': {
      const from = addDays(startOfWeek(), -7);
      return { from, to: addDays(from, 7) };
    }
    case 'month':
      return { from: new Date(now.getFullYear(), now.getMonth(), 1), to: new Date(now.getFullYear(), now.getMonth() + 1, 1) };
    case 'lastmonth':
      return { from: new Date(now.getFullYear(), now.getMonth() - 1, 1), to: new Date(now.getFullYear(), now.getMonth(), 1) };
    default: {
      const from = startOfWeek();
      return { from, to: addDays(from, 7) };
    }
  }
}

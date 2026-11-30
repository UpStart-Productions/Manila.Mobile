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
      <div class="manila-segment">
        <ion-segment [value]="range()" (ionChange)="setRange($any($event).detail.value)" [scrollable]="true">
          <ion-segment-button value="week"><ion-label>This week</ion-label></ion-segment-button>
          <ion-segment-button value="lastweek"><ion-label>Last week</ion-label></ion-segment-button>
          <ion-segment-button value="month"><ion-label>This month</ion-label></ion-segment-button>
          <ion-segment-button value="lastmonth"><ion-label>Last month</ion-label></ion-segment-button>
        </ion-segment>
      </div>
      <p class="manila-note">{{ rangeLabel() }}</p>

      @if (error()) {
        <div class="manila-state"><p>{{ error() }}</p></div>
      } @else {
        <div class="manila-stats">
          <div class="manila-stat manila-stat--dark">
            <span class="manila-stat__value">{{ loading() ? '–' : fmt(total()) }}</span>
            Total hours
          </div>
          <div class="manila-stat">
            <span class="manila-stat__value">{{ loading() ? '–' : fmt(billable()) }}</span>
            Billable
          </div>
          <div class="manila-stat">
            <span class="manila-stat__value">{{ loading() ? '–' : fmt(total() - billable()) }}</span>
            Non-billable
          </div>
        </div>
        @if (total() > 0) {
          <div class="manila-page-pad split">
            <div class="manila-bar" [attr.aria-label]="billablePct() + '% billable'">
              <span class="manila-bar__fill" [style.width.%]="billablePct()"></span>
            </div>
            <p class="t-caption t-muted">{{ billablePct() }}% billable · {{ fmt(dailyAverage()) }} per day worked</p>
          </div>
        }

        <div class="manila-segment">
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
              <div class="manila-row report-row">
                <div class="manila-row">
                  <span class="manila-row__text">
                    <span class="manila-row__title">{{ r.label }}</span>
                    @if (r.sub) { <span class="manila-row__sub">{{ r.sub }}</span> }
                  </span>
                  <span class="manila-row__value">{{ fmt(r.minutes) }}</span>
                </div>
                <div class="manila-bar manila-bar--thin">
                  <span class="manila-bar__fill" [style.width.%]="pct(r.billable)"></span>
                  <span class="manila-bar__fill manila-bar__fill--muted" [style.width.%]="pct(r.minutes - r.billable)"></span>
                </div>
              </div>
            }
          </div>
          <div class="manila-page-pad manila-legend">
            <span class="manila-legend__key manila-bar__fill"></span>Billable
            <span class="manila-legend__key manila-bar__fill manila-bar__fill--muted"></span>Non-billable
          </div>
        }
      }
    </ion-content>
  `,
  styles: [
    `
      /* Each report row stacks the label line over its bar. */
      .report-row {
        flex-direction: column;
        align-items: stretch;
        gap: var(--space-2);
      }
      .report-row > .manila-row {
        padding: 0;
        border: 0;
      }
      .split p {
        margin: var(--space-1) 0 0;
      }
      .manila-stats {
        grid-template-columns: 1.3fr 1fr 1fr;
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

import { Component, Input, OnInit, computed, inject, signal } from '@angular/core';
import { ModalController } from '@ionic/angular/standalone';
import { LucideAngularModule } from 'lucide-angular';

/** yyyy-mm-dd for a local date. */
export function isoDate(d: Date): string {
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

function parseIso(value: string): Date {
  const [y, m, d] = value.slice(0, 10).split('-').map(Number);
  return new Date(y, m - 1, d);
}

function addDays(d: Date, n: number): Date {
  const out = new Date(d);
  out.setDate(out.getDate() + n);
  return out;
}

/** Asana-style date sheet. Open it with DatePickerService.pick, not directly. */
@Component({
  selector: 'app-date-sheet',
  imports: [LucideAngularModule],
  template: `
    <div class="date-sheet">
      <div class="manila-sheet-actions top">
        <button type="button" class="manila-btn manila-btn--text" (click)="cancel()">Cancel</button>
      </div>

      <div class="quick">
        @for (q of quick; track q.label) {
          <button type="button" class="manila-btn" [class.is-on]="selected() === q.value" (click)="choose(q.value)">{{ q.label }}</button>
        }
      </div>

      <div class="month">
        <button type="button" class="manila-icon-btn" aria-label="Previous month" (click)="shiftMonth(-1)"><i-lucide name="chevron-left" [size]="22"></i-lucide></button>
        <span class="t-body">{{ monthLabel() }}</span>
        <button type="button" class="manila-icon-btn" aria-label="Next month" (click)="shiftMonth(1)"><i-lucide name="chevron-right" [size]="22"></i-lucide></button>
      </div>

      <div class="grid" role="grid">
        @for (w of weekdays; track $index) {
          <span class="t-caption t-faint weekday">{{ w }}</span>
        }
        @for (cell of cells(); track $index) {
          @if (cell) {
            <button
              type="button"
              class="day t-body"
              [class.is-past]="cell.iso < todayIso"
              [class.is-today]="cell.iso === todayIso"
              [class.is-selected]="cell.iso === selected()"
              [attr.aria-label]="cell.label"
              (click)="choose(cell.iso)"
            >
              {{ cell.day }}
            </button>
          } @else {
            <span></span>
          }
        }
      </div>

      <div class="footer">
        @if (allowRemove) {
          <button type="button" class="manila-btn" (click)="remove()">Remove date</button>
        }
        <button type="button" class="manila-btn manila-btn--primary" [disabled]="!selected()" (click)="done()">Done</button>
      </div>
    </div>
  `,
  styles: [
    `
      .date-sheet {
        padding: var(--space-3) var(--space-5) calc(var(--space-4) + var(--ion-safe-area-bottom, 0px));
      }
      .top {
        justify-content: flex-start;
        margin: 0 0 var(--space-3) calc(-1 * var(--space-2));
      }
      /* Today / Tomorrow / Next Monday. */
      .quick {
        display: grid;
        grid-template-columns: repeat(3, 1fr);
        gap: var(--space-2);
      }
      .quick .manila-btn {
        padding: 0;
        border-color: transparent;
        background: var(--manila-surface-header);
        color: var(--manila-navy-text);
      }
      .quick .manila-btn.is-on {
        background: var(--manila-ocean-50);
        color: var(--manila-ocean-dark);
      }
      .month {
        display: flex;
        align-items: center;
        justify-content: space-between;
        margin: var(--space-4) 0 var(--space-2);
        color: var(--manila-navy-text);
      }
      /* Seven columns, Sunday first. */
      .grid {
        display: grid;
        grid-template-columns: repeat(7, 1fr);
        row-gap: var(--space-1);
        justify-items: center;
        align-items: center;
      }
      .weekday {
        padding: var(--space-2) 0;
      }
      .day {
        width: var(--size-control);
        height: var(--size-control);
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 0;
        border: 1.5px solid transparent;
        border-radius: 50%;
        background: none;
        color: var(--manila-navy);
        font-variant-numeric: tabular-nums;
        -webkit-tap-highlight-color: transparent;
      }
      .day.is-past {
        color: var(--manila-text-faint);
      }
      .day.is-today {
        border-color: var(--ion-color-primary);
      }
      .day.is-selected {
        border-color: var(--ion-color-primary);
        background: var(--ion-color-primary);
        color: var(--manila-on-dark);
      }
      .footer {
        display: flex;
        gap: var(--space-3);
        margin-top: var(--space-5);
      }
      .footer .manila-btn {
        flex: 1;
      }
    `,
  ],
})
export class DateSheetComponent implements OnInit {
  /** Starting value (yyyy-mm-dd); empty for none. */
  @Input() value: string | null = null;
  /** Show "Remove date" (when there is a date to remove). */
  @Input() allowRemove = false;

  private readonly modal = inject(ModalController);

  readonly weekdays = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
  readonly todayIso = isoDate(new Date());
  readonly selected = signal<string | null>(null);
  private readonly month = signal(new Date());

  readonly quick = (() => {
    const today = new Date();
    const daysToMonday = ((8 - today.getDay()) % 7) || 7;
    return [
      { label: 'Today', value: isoDate(today) },
      { label: 'Tomorrow', value: isoDate(addDays(today, 1)) },
      { label: 'Next Monday', value: isoDate(addDays(today, daysToMonday)) },
    ];
  })();

  readonly monthLabel = computed(() => this.month().toLocaleDateString(undefined, { month: 'long', year: 'numeric' }));

  /** Blank cells before the 1st, then each day of the month. */
  readonly cells = computed(() => {
    const m = this.month();
    const first = new Date(m.getFullYear(), m.getMonth(), 1);
    const days = new Date(m.getFullYear(), m.getMonth() + 1, 0).getDate();
    const out: ({ day: number; iso: string; label: string } | null)[] = Array.from({ length: first.getDay() }, () => null);
    for (let d = 1; d <= days; d++) {
      const date = new Date(m.getFullYear(), m.getMonth(), d);
      out.push({ day: d, iso: isoDate(date), label: date.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' }) });
    }
    return out;
  });

  ngOnInit(): void {
    const start = this.value ? parseIso(this.value) : new Date();
    this.selected.set(this.value ? this.value.slice(0, 10) : null);
    this.month.set(new Date(start.getFullYear(), start.getMonth(), 1));
  }

  shiftMonth(n: number): void {
    const m = this.month();
    this.month.set(new Date(m.getFullYear(), m.getMonth() + n, 1));
  }

  choose(iso: string): void {
    this.selected.set(iso);
    const d = parseIso(iso);
    this.month.set(new Date(d.getFullYear(), d.getMonth(), 1));
  }

  done(): void {
    void this.modal.dismiss({ value: this.selected() }, 'select');
  }

  remove(): void {
    void this.modal.dismiss({ value: null }, 'select');
  }

  cancel(): void {
    void this.modal.dismiss(null, 'cancel');
  }
}

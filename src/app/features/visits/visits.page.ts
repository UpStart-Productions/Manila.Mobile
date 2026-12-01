import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { IonContent, IonRefresher, IonRefresherContent, IonSpinner, RefresherCustomEvent, ToastController } from '@ionic/angular/standalone';
import { LucideAngularModule } from 'lucide-angular';
import { MainHeaderComponent } from '../../shared/main-header.component';
import { SkeletonListComponent } from '../../shared/skeleton-list.component';
import { AuthService } from '../../core/auth.service';
import { VisitsService } from '../../core/visits.service';
import { Visit, VisitDetail } from '../../core/models';
import { resolveAssetUrl } from '../../core/asset-url.util';
import { apiErrorMessage } from '../../shared/initials';
import { clockLabel, hoursLabel, plannedMinutes, visitDay, visitDayLabel, visitDayTile, visitTime, visitWhen } from './visits.util';

const AHEAD_DAYS = 21;

/**
 * The crew's home: today's visits (the next one as a big card with the property photo), what's coming
 * up, and open visits at their properties they can claim. Replaces the Schedule placeholder.
 */
@Component({
  selector: 'app-visits',
  imports: [RouterLink, LucideAngularModule, MainHeaderComponent, SkeletonListComponent, IonContent, IonRefresher, IonRefresherContent, IonSpinner],
  template: `
    <app-main-header title="Visits"></app-main-header>
    <ion-content class="manila-list-content">
      <ion-refresher slot="fixed" (ionRefresh)="refresh($event)"><ion-refresher-content></ion-refresher-content></ion-refresher>

      @if (loading()) {
        <app-skeleton-list [rows]="4"></app-skeleton-list>
      } @else if (error()) {
        <div class="manila-state">
          <div class="manila-state-icon"><i-lucide name="cloud-off" [size]="26"></i-lucide></div>
          <h2>Visits did not load</h2>
          <p>{{ error() }}</p>
        </div>
      } @else {
        @if (next(); as v) {
          <div class="manila-section-head">{{ visitDayLabel(v.startAt, v.timezone) }}</div>
          <a class="manila-card next-visit" [routerLink]="['/tabs/visits', v.id]">
            @if (nextDetail()?.property; as prop) {
              <div class="manila-photo-frame">
                @if (prop.photoUrl; as photo) {
                  <img class="manila-photo" [src]="resolveAssetUrl(photo)" alt="" />
                } @else {
                  <span class="manila-photo"><i-lucide name="house" [size]="28"></i-lucide></span>
                }
                @if (prop.occupied) {
                  <span class="manila-photo-badge manila-chip">Occupied</span>
                }
              </div>
            }
            <div class="next-visit__body">
              <span class="manila-chip">{{ visitWhen(v) }}</span>
              <span class="manila-row__text">
                <span class="t-heading">{{ v.clientName }}</span>
                <span class="manila-row__sub">{{ v.visitType.name }} · {{ hoursLabel(plannedMinutes(v)) }}</span>
              </span>
              @if (nextDetail()?.property; as p) {
                <div class="manila-facts">
                  <div>Check-out<span class="manila-facts__value">{{ clockLabel(p.checkOutTime) }}</span></div>
                  <div>Next check-in<span class="manila-facts__value">{{ p.nextCheckIn ? nextCheckInLabel(p.nextCheckIn.date, p.nextCheckIn.time) : 'None booked' }}</span></div>
                </div>
              }
            </div>
          </a>
        }

        @if (today().length) {
          <div class="manila-section-head">{{ next() ? 'Also today' : 'Today' }}</div>
          <div class="manila-card">
            @for (v of today(); track v.id) {
              <a class="manila-row" [routerLink]="['/tabs/visits', v.id]">
                <span class="manila-tile manila-tile--date" [class.manila-tile--muted]="v.status === 'COMPLETED'">
                  <span>{{ visitDayTile(v.startAt, v.timezone).weekday }}</span><span>{{ visitDayTile(v.startAt, v.timezone).day }}</span>
                </span>
                <span class="manila-row__text">
                  <span class="manila-row__title">{{ v.visitType.name }}</span>
                  <span class="manila-row__sub">{{ v.clientName }} · {{ v.allDay ? 'Sometime today' : visitTime(v.startAt, v.timezone) }}</span>
                </span>
                @if (v.status === 'COMPLETED') {
                  <span class="manila-chip manila-chip--muted"><i-lucide name="check" [size]="14"></i-lucide>Done</span>
                }
              </a>
            }
          </div>
        }

        @if (upcoming().length) {
          <div class="manila-section-head">Coming up</div>
          <div class="manila-card">
            @for (v of upcoming(); track v.id) {
              <a class="manila-row" [routerLink]="['/tabs/visits', v.id]">
                <span class="manila-tile manila-tile--date">
                  <span>{{ visitDayTile(v.startAt, v.timezone).weekday }}</span><span>{{ visitDayTile(v.startAt, v.timezone).day }}</span>
                </span>
                <span class="manila-row__text">
                  <span class="manila-row__title">{{ v.visitType.name }}</span>
                  <span class="manila-row__sub">{{ v.clientName }} · {{ v.allDay ? visitWhen(v) : visitTime(v.startAt, v.timezone) }}</span>
                </span>
                <i-lucide name="chevron-right" [size]="18" class="t-muted"></i-lucide>
              </a>
            }
          </div>
        }

        @if (open().length) {
          <div class="manila-section-head">Open to claim <span class="count-badge">{{ open().length }}</span></div>
          <div class="manila-card">
            @for (v of open(); track v.id) {
              <div class="manila-row">
                <a class="manila-tile manila-tile--date manila-tile--open" [routerLink]="['/tabs/visits', v.id]" [attr.aria-label]="'Open ' + v.visitType.name">
                  <span>{{ visitDayTile(v.startAt, v.timezone).weekday }}</span><span>{{ visitDayTile(v.startAt, v.timezone).day }}</span>
                </a>
                <a class="manila-row__text" [routerLink]="['/tabs/visits', v.id]">
                  <span class="manila-row__title">{{ v.visitType.name }}</span>
                  <span class="manila-row__sub">{{ v.clientName }} · {{ visitDayLabel(v.startAt, v.timezone) }}{{ v.allDay ? '' : ', ' + visitTime(v.startAt, v.timezone) }}</span>
                </a>
                <button type="button" class="manila-btn manila-btn--soft manila-btn--pill" [disabled]="claiming() === v.id" (click)="claim(v)">
                  @if (claiming() === v.id) { <ion-spinner name="crescent"></ion-spinner> } @else { Claim }
                </button>
              </div>
            }
          </div>
        }

        @if (!next() && !today().length && !upcoming().length && !open().length) {
          <div class="manila-state">
            <div class="manila-state-icon"><i-lucide name="calendar-check" [size]="26"></i-lucide></div>
            <h2>No visits coming up</h2>
            <p>When a visit is given to you, it shows up here and you get a notification.</p>
          </div>
        }
      }
    </ion-content>
  `,
  styles: [
    `
      /* The next visit: photo on top, then when, where and the stay times. Only this screen has it. */
      .next-visit {
        display: block;
        color: inherit;
        text-decoration: none;
      }
      .next-visit__body {
        display: flex;
        flex-direction: column;
        align-items: flex-start;
        gap: var(--space-3);
        padding: var(--space-4);
      }
      .next-visit__body .manila-facts {
        align-self: stretch;
        padding-top: var(--space-3);
        border-top: 1px solid var(--manila-border);
      }
    `,
  ],
})
export class VisitsPage {
  private readonly visitsService = inject(VisitsService);
  private readonly auth = inject(AuthService);
  private readonly toasts = inject(ToastController);

  readonly visitDayLabel = visitDayLabel;
  readonly visitDayTile = visitDayTile;
  readonly visitTime = visitTime;
  readonly visitWhen = visitWhen;
  readonly clockLabel = clockLabel;
  readonly hoursLabel = hoursLabel;
  readonly plannedMinutes = plannedMinutes;
  readonly resolveAssetUrl = resolveAssetUrl;

  readonly visits = signal<Visit[]>([]);
  readonly nextDetail = signal<VisitDetail | null>(null);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly claiming = signal<string | null>(null);

  private readonly mine = computed(() => {
    const me = this.auth.currentUser()?.id;
    return this.visits().filter((v) => v.teamMember?.id === me && v.status !== 'CANCELLED');
  });

  /** The next visit still to do today (big card). */
  readonly next = computed(() => this.mine().find((v) => this.isToday(v) && v.status !== 'COMPLETED') ?? null);
  /** Today's other visits, done ones included. */
  readonly today = computed(() => this.mine().filter((v) => this.isToday(v) && v.id !== this.next()?.id));
  readonly upcoming = computed(() => this.mine().filter((v) => !this.isToday(v) && new Date(v.startAt).getTime() > Date.now()));
  readonly open = computed(() => this.visits().filter((v) => !v.teamMember && v.status === 'SCHEDULED' && new Date(v.endAt).getTime() > Date.now()));

  constructor() {
    void this.load();
  }

  async refresh(event: RefresherCustomEvent): Promise<void> {
    await this.load(false);
    await event.target.complete();
  }

  /** "4:00 PM today" or "4:00 PM Fri, Dec 4". */
  nextCheckInLabel(date: string, time: string): string {
    const day = date === this.todayLocal() ? 'today' : new Date(`${date}T12:00:00`).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
    return `${clockLabel(time)} ${day}`;
  }

  async claim(v: Visit): Promise<void> {
    this.claiming.set(v.id);
    try {
      await firstValueFrom(this.visitsService.claim(v.id));
      await this.toast(`${v.visitType.name} is yours.`);
      await this.load(false);
    } catch (err) {
      await this.toast((err as { error?: { message?: string } })?.error?.message ?? 'That did not work. Try again.');
    } finally {
      this.claiming.set(null);
    }
  }

  private async load(showSpinner = true): Promise<void> {
    if (showSpinner) this.loading.set(true);
    this.error.set(null);
    const from = new Date();
    from.setHours(0, 0, 0, 0);
    const to = new Date(from.getTime() + AHEAD_DAYS * 86400000);
    try {
      this.visits.set(await firstValueFrom(this.visitsService.list(from, to)));
      const next = this.next();
      this.nextDetail.set(next ? await firstValueFrom(this.visitsService.get(next.id)).catch(() => null) : null);
    } catch (err) {
      this.error.set(apiErrorMessage(err, 'your visits'));
    } finally {
      this.loading.set(false);
    }
  }

  private isToday(v: Visit): boolean {
    return visitDay(v.startAt, v.timezone) === visitDay(new Date().toISOString(), v.timezone);
  }

  private todayLocal(): string {
    return visitDay(new Date().toISOString());
  }

  private async toast(message: string): Promise<void> {
    const t = await this.toasts.create({ message, duration: 2400, position: 'top' });
    await t.present();
  }
}

import { Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { Capacitor } from '@capacitor/core';
import {
  AlertController,
  IonButton,
  IonContent,
  IonRefresher,
  IonRefresherContent,
  IonSpinner,
  ModalController,
  RefresherCustomEvent,
  ToastController,
} from '@ionic/angular/standalone';
import { LucideAngularModule } from 'lucide-angular';
import { DetailHeaderComponent } from '../../shared/detail-header.component';
import { VisitsService } from '../../core/visits.service';
import { PropertyGuideItem, VisitDetail, VisitLogForm, money } from '../../core/models';
import { PropertyGuideEntrySheet } from './property-guide-entry.sheet';
import { resolveAssetUrl } from '../../core/asset-url.util';
import { apiErrorMessage } from '../../shared/initials';
import { clockLabel, hoursLabel, visitDayLabel, visitWhen } from './visits.util';

/**
 * One visit: the property (photo, address, check-out, next check-in, party size; never guest names), notes,
 * checklists, and one Mark done. Nobody starts or stops a clock: a flat-fee visit goes on the timesheet at its
 * planned hours, and an hourly one asks how many hours.
 */
@Component({
  selector: 'app-visit-detail',
  imports: [RouterLink, LucideAngularModule, DetailHeaderComponent, IonContent, IonRefresher, IonRefresherContent, IonButton, IonSpinner],
  template: `
    <app-detail-header backHref="/tabs/visits"></app-detail-header>
    <ion-content class="manila-list-content">
      <ion-refresher slot="fixed" (ionRefresh)="refresh($event)"><ion-refresher-content></ion-refresher-content></ion-refresher>

      @if (visit(); as v) {
        @if (v.property; as prop) {
          <div class="manila-photo-frame">
            @if (prop.photoUrl; as photo) {
              <img class="manila-photo manila-photo--lg" [src]="resolveAssetUrl(photo)" alt="" />
            } @else {
              <span class="manila-photo manila-photo--lg"><i-lucide name="house" [size]="32"></i-lucide></span>
            }
            @if (prop.occupied) {
              <span class="manila-photo-badge manila-chip">Occupied</span>
            }
          </div>
        }

        <div class="manila-hero">
          <div class="manila-hero-head">
            <h1>{{ v.clientName }}</h1>
            @if (v.property?.address; as address) {
              <a class="manila-chip manila-chip--outline" [href]="mapsUrl(address)"><i-lucide name="map-pin" [size]="14"></i-lucide>Directions</a>
            }
          </div>
          @if (v.status === 'COMPLETED' || v.status === 'CANCELLED' || !v.teamMember) {
            <div class="manila-chip-row">
              @if (v.status === 'COMPLETED') {
                <span class="manila-chip manila-chip--muted"><i-lucide name="check" [size]="14"></i-lucide>Done</span>
              } @else if (v.status === 'CANCELLED') {
                <span class="manila-chip manila-chip--muted">Cancelled</span>
              } @else if (!v.teamMember) {
                <span class="manila-chip">Open</span>
              }
            </div>
          }
        </div>

        <div class="manila-card manila-card--pad manila-facts-panel">
          <p class="manila-facts-panel__visit">{{ visitFactLabel(v) }}</p>
          <div class="manila-facts manila-facts--inline">
            @if (v.property; as p) {
              <div>Check-out<span class="manila-facts__value">{{ clockLabel(p.checkOutTime) }}</span></div>
              <div>Next check-in<span class="manila-facts__value">{{ p.nextCheckIn ? nextCheckInLabel(p.nextCheckIn.date, p.nextCheckIn.time) : 'None booked' }}</span></div>
              @if (p.nextCheckIn?.partySize != null) {
                <div>Party size<span class="manila-facts__value">{{ p.nextCheckIn!.partySize }} {{ p.nextCheckIn!.partySize === 1 ? 'guest' : 'guests' }}</span></div>
              }
            }
            @if (payLabel(); as pay) {
              <div>Pay<span class="manila-facts__value">{{ pay }}</span></div>
            }
          </div>
        </div>

        @if (v.forms.length) {
          <div class="manila-card">
            @for (f of v.forms; track f.formId) {
              <a class="manila-row" [routerLink]="['/tabs/visits', v.id, 'forms', f.formId]">
                <span class="manila-tile" [class.manila-tile--muted]="!f.submittedAt"><i-lucide [name]="f.submittedAt ? 'circle-check' : 'clipboard-list'" [size]="18"></i-lucide></span>
                <span class="manila-row__text">
                  <span class="manila-row__title">{{ f.formName }}</span>
                  <span class="manila-row__sub">{{ formStatus(f) }}</span>
                </span>
                <i-lucide name="chevron-right" [size]="18" class="t-muted"></i-lucide>
              </a>
            }
          </div>
        }

        @if (v.property) {
          <div class="manila-card">
            <a class="manila-row" [routerLink]="['/tabs/visits/properties', v.clientId, 'messages']" [queryParams]="{ visitId: v.id }">
              <span class="manila-tile"><i-lucide name="message-square" [size]="18"></i-lucide></span>
              <span class="manila-row__text">
                <span class="manila-row__title">Messages</span>
                <span class="manila-row__sub">Something broken, missing or low? Tell the business.</span>
              </span>
              <i-lucide name="chevron-right" [size]="18" class="t-muted"></i-lucide>
            </a>
          </div>
        }

        @if (v.guide; as guide) {
          @if (guide.length) {
            <div class="manila-card">
              <div class="manila-group-head">
                <button
                  type="button"
                  class="manila-group-head__toggle"
                  [class.is-collapsed]="!guideOpen()"
                  (click)="guideOpen.set(!guideOpen())"
                  [attr.aria-expanded]="guideOpen()"
                >
                  <i-lucide name="chevron-down" [size]="20"></i-lucide>
                  <span class="t-ellipsis">Property guide</span>
                </button>
                <span class="count-badge">{{ guide.length }}</span>
              </div>
              @if (guideOpen()) {
                @for (g of guide; track $index) {
                  <button type="button" class="manila-row" (click)="openGuideEntry(g)">
                    <span class="manila-row__text">
                      <span class="manila-row__title">{{ g.topic }}</span>
                    </span>
                    <i-lucide name="chevron-right" [size]="18" class="t-muted"></i-lucide>
                  </button>
                }
              }
            </div>
          }
        }

        @if (v.notes) {
          <div class="manila-section-head">Notes</div>
          <div class="manila-card manila-card--pad t-body t-pre">{{ v.notes }}</div>
        }

        @if (error()) {
          <p class="manila-error">{{ error() }}</p>
        }
        @if (v.canClaim) {
          <div class="manila-page-pad manila-form-actions">
            <ion-button expand="block" [disabled]="busy()" (click)="claim()">
              @if (busy()) { <ion-spinner name="crescent"></ion-spinner> } @else { Claim this visit }
            </ion-button>
          </div>
        } @else if (canMarkDone()) {
          <div class="manila-page-pad manila-form-actions">
            <ion-button expand="block" [disabled]="busy()" (click)="markDone()">
              @if (busy()) { <ion-spinner name="crescent"></ion-spinner> } @else { Mark done }
            </ion-button>
          </div>
        }
      } @else if (loadError()) {
        <div class="manila-state"><p>{{ loadError() }}</p></div>
      } @else {
        <div class="manila-state"><p>Loading…</p></div>
      }
    </ion-content>
  `,
})
export class VisitDetailPage {
  private readonly visitsService = inject(VisitsService);
  private readonly alerts = inject(AlertController);
  private readonly toasts = inject(ToastController);
  private readonly router = inject(Router);
  private readonly modals = inject(ModalController);
  private readonly id = inject(ActivatedRoute).snapshot.paramMap.get('id') ?? '';

  /** Property guide list: collapsed until expanded. */
  readonly guideOpen = signal(false);

  readonly resolveAssetUrl = resolveAssetUrl;
  readonly clockLabel = clockLabel;
  readonly visitDayLabel = visitDayLabel;
  readonly visitWhen = visitWhen;

  readonly visit = signal<VisitDetail | null>(null);
  readonly loadError = signal<string | null>(null);
  readonly error = signal<string | null>(null);
  readonly busy = signal(false);

  readonly canMarkDone = computed(() => {
    const v = this.visit();
    return !!v && v.canWork && !!v.teamMember && (v.status === 'SCHEDULED' || v.status === 'IN_PROGRESS');
  });

  /** "$250 per visit", "Your rate per visit", or "By the hour". */
  readonly payLabel = computed(() => {
    const pay = this.visit()?.pay;
    if (!pay) return null;
    if (pay.flat) return pay.amount != null ? `${money(pay.amount)} per visit` : 'Your rate per visit';
    return 'By the hour';
  });

  constructor() {
    void this.load();
  }

  async refresh(event: RefresherCustomEvent): Promise<void> {
    await this.load();
    await event.target.complete();
  }

  formStatus(f: VisitLogForm): string {
    if (f.submittedAt) return 'Done';
    return f.recordId ? 'In progress' : 'Not started';
  }

  /** "4:00 PM today" or "4:00 PM Fri, Dec 4". */
  nextCheckInLabel(date: string, time: string): string {
    const v = this.visit();
    const visitDay = v ? new Intl.DateTimeFormat('en-CA', { timeZone: v.timezone }).format(new Date(v.startAt)) : '';
    const day = date === visitDay ? 'same day' : new Date(`${date}T12:00:00`).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
    return `${clockLabel(time)} ${day}`;
  }

  /** "Turnover clean · Fri, Dec 4" (and the time window when it is not all-day). */
  visitFactLabel(v: VisitDetail): string {
    const day = visitDayLabel(v.startAt, v.timezone);
    if (v.allDay) return `${v.visitType.name} · ${day}`;
    return `${v.visitType.name} · ${day}, ${visitWhen(v)}`;
  }

  async openGuideEntry(entry: PropertyGuideItem): Promise<void> {
    const modal = await this.modals.create({ component: PropertyGuideEntrySheet, componentProps: { entry } });
    await modal.present();
  }

  /** Apple Maps on iPhone, Google Maps elsewhere. */
  mapsUrl(address: string): string {
    const q = encodeURIComponent(address);
    return Capacitor.getPlatform() === 'ios' ? `https://maps.apple.com/?q=${q}` : `https://www.google.com/maps/search/?api=1&query=${q}`;
  }

  async claim(): Promise<void> {
    this.busy.set(true);
    this.error.set(null);
    try {
      this.visit.set(await this.visitsService.claimWithOccupancy(this.id));
      await this.toast('This visit is yours.');
    } catch (err) {
      this.error.set(this.message(err));
    } finally {
      this.busy.set(false);
    }
  }

  /** Flat fee: confirm (hours and pay are set). By the hour: ask how many hours, starting at the plan. */
  async markDone(): Promise<void> {
    const v = this.visit();
    if (!v) return;
    const pay = v.pay;
    const planned = pay?.plannedMin ?? 0;
    const unfinished = v.forms.filter((f) => !f.submittedAt).length;
    const warning = unfinished ? `Your checklist isn't finished yet. ` : '';
    if (!pay || pay.flat) {
      const what = pay ? `It goes on your timesheet as ${hoursLabel(planned)}${pay.amount != null ? `, ${money(pay.amount)} flat` : ' at your per-visit rate'}.` : '';
      const alert = await this.alerts.create({
        header: 'Mark this visit done?',
        message: `${warning}${what}`.trim() || undefined,
        buttons: [
          { text: 'Not yet', role: 'cancel' },
          { text: 'Mark done', handler: () => void this.finish() },
        ],
      });
      await alert.present();
      return;
    }
    const alert = await this.alerts.create({
      header: 'How many hours?',
      message: `${warning}Billed at your hourly rate. Add drive time as its own entry on the Time tab.`,
      inputs: [{ name: 'hours', type: 'number', value: Math.round((planned / 60) * 100) / 100, min: 0.25, max: 24, attributes: { step: 0.25, inputmode: 'decimal' } }],
      buttons: [
        { text: 'Not yet', role: 'cancel' },
        {
          text: 'Mark done',
          handler: (data: { hours?: string }) => {
            const hours = Number(data.hours);
            if (!Number.isFinite(hours) || hours < 0.25 || hours > 24) {
              void this.toast('Enter the hours, from 0.25 to 24.');
              return false;
            }
            void this.finish(Math.round(hours * 100) / 100);
            return true;
          },
        },
      ],
    });
    await alert.present();
  }

  private async finish(hours?: number): Promise<void> {
    this.busy.set(true);
    this.error.set(null);
    try {
      this.visit.set(await firstValueFrom(this.visitsService.markDone(this.id, hours)));
      await this.toast('Marked done. It’s on your timesheet.');
      void this.router.navigateByUrl('/tabs/visits', { replaceUrl: true });
    } catch (err) {
      this.error.set(this.message(err));
    } finally {
      this.busy.set(false);
    }
  }

  private async load(): Promise<void> {
    try {
      this.visit.set(await this.visitsService.getWithOccupancy(this.id));
      this.loadError.set(null);
    } catch (err) {
      this.loadError.set(apiErrorMessage(err, 'this visit'));
    }
  }

  private message(err: unknown): string {
    return (err as { error?: { message?: string } })?.error?.message ?? 'That did not work. Try again.';
  }

  private async toast(message: string): Promise<void> {
    const t = await this.toasts.create({ message, duration: 2400, position: 'top' });
    await t.present();
  }
}

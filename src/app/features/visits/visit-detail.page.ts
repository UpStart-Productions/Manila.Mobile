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
  ViewWillEnter,
} from '@ionic/angular/standalone';
import { LucideAngularModule } from 'lucide-angular';
import { DetailHeaderComponent } from '../../shared/detail-header.component';
import { DynamicLucideComponent } from '../../shared/dynamic-lucide.component';
import { VisitsService } from '../../core/visits.service';
import { StaysService } from '../../core/stays.service';
import { PropertyGuideItem, VisitDetail, VisitLogForm, money } from '../../core/models';
import { PropertyGuideEntrySheet } from './property-guide-entry.sheet';
import { PropertyMessagesRowComponent } from './property-messages-row.component';
import { propertyMessageBadge } from './property-messages.util';
import { PropertyMessagesService } from '../../core/property-messages.service';
import { PropertyTopic } from '../../core/models';
import { resolveAssetUrl } from '../../core/asset-url.util';
import { apiErrorMessage } from '../../shared/initials';
import { blurOnClose, bottomSheet } from '../../shared/sheets/bottom-sheet';
import { addVisitToDeviceCalendar } from './visit-device-calendar';
import { clockLabel, hoursLabel, visitDayLabel, visitWhen } from './visits.util';

/**
 * One visit: the property (photo, address, check-out, next check-in, party size; never guest names), notes,
 * checklists, and one Mark done. Nobody starts or stops a clock: a flat-fee visit goes on the timesheet at its
 * planned hours, and an hourly one asks how many hours.
 */
@Component({
  selector: 'app-visit-detail',
  imports: [RouterLink, LucideAngularModule, DetailHeaderComponent, DynamicLucideComponent, PropertyMessagesRowComponent, IonContent, IonRefresher, IonRefresherContent, IonButton, IonSpinner],
  template: `
    <app-detail-header
      backHref="/tabs/visits"
      [headerIcon]="visit() ? 'calendar' : undefined"
      headerIconLabel="Add to calendar"
      (headerIconClick)="onAddToCalendar()"
    ></app-detail-header>
    <ion-content class="manila-list-content">
      <ion-refresher slot="fixed" (ionRefresh)="refresh($event)"><ion-refresher-content></ion-refresher-content></ion-refresher>

      @if (visit(); as v) {
        @if (v.property; as prop) {
          <div class="manila-photo-frame">
            @if (prop.photoUrl; as photo) {
              <img class="manila-photo manila-photo--lg" [src]="resolveAssetUrl(photo, 'md')" alt="" loading="lazy" />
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
                <span class="manila-chip manila-chip--success"><i-lucide name="check" [size]="14"></i-lucide>Done</span>
              } @else if (v.status === 'CANCELLED') {
                <span class="manila-chip manila-chip--muted">Cancelled</span>
              } @else if (!v.teamMember) {
                <span class="manila-chip">Open</span>
              }
            </div>
          }
        </div>

        <div class="manila-card manila-card--pad manila-facts-panel">
          <div class="manila-facts-panel__head">
            <p class="manila-facts-panel__type">{{ v.visitType.name }}</p>
            <p class="manila-facts-panel__when t-secondary t-muted">{{ visitWhenLine(v) }}</p>
          </div>
          <!-- Check-out, party size and next check-in only matter after a stay (turnovers), not for an inspection. -->
          @if (v.turnoverStayId && v.property; as p) {
            <div class="manila-facts manila-facts--inline">
              <div>Check-out<span class="manila-facts__value">{{ clockLabel(p.checkOutTime) }}</span></div>
              @if (p.nextCheckIn?.partySize != null) {
                <div>Party size<span class="manila-facts__value">{{ p.nextCheckIn!.partySize }} {{ p.nextCheckIn!.partySize === 1 ? 'guest' : 'guests' }}</span></div>
              }
              <div>Next check-in<span class="manila-facts__value">{{ p.nextCheckIn ? nextCheckInLabel(p.nextCheckIn.date, p.nextCheckIn.time) : 'None booked' }}</span></div>
            </div>
          }
        </div>

        @if (v.forms.length) {
          <div class="manila-card">
            @for (f of v.forms; track f.formId) {
              <a class="manila-row" [routerLink]="['/tabs/visits', v.id, 'forms', f.formId]">
                <span
                  class="manila-tile"
                  [class.manila-tile--success]="formDone(f)"
                  [class.manila-tile--muted]="!formDone(f)"
                ><i-lucide [name]="formDone(f) ? 'circle-check' : 'clipboard-list'" [size]="18"></i-lucide></span>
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
            <app-property-messages-row
              [clientId]="v.clientId"
              [visitId]="v.id"
              [unreadCount]="messageUnreadCount()"
              [unreadUrgent]="messageUnreadUrgent()"
            ></app-property-messages-row>
          </div>
        }

        @if (v.guide; as guide) {
          @if (guide.length) {
            <div class="manila-card manila-collapsible" [class.is-open]="guideOpen()">
              <button
                type="button"
                class="manila-row manila-collapsible__head"
                (click)="guideOpen.set(!guideOpen())"
                [attr.aria-expanded]="guideOpen()"
              >
                <i-lucide name="chevron-down" [size]="20" aria-hidden="true"></i-lucide>
                <span class="manila-row__text">
                  <span class="manila-row__title">Property guide</span>
                </span>
                <span class="count-badge count-badge--muted">{{ guide.length }}</span>
              </button>
              @if (guideOpen()) {
                @for (g of guide; track g.id ?? $index) {
                  <button type="button" class="manila-row" (click)="openGuideEntry(g)">
                    @if (g.photoUrl; as photo) {
                      <span class="manila-avatar manila-avatar--lg" aria-hidden="true">
                        <img [src]="resolveAssetUrl(photo, 'sm')" alt="" loading="lazy" />
                      </span>
                    }
                    <span class="manila-row__text">
                      <span class="manila-guide-topic-title">
                        <app-dynamic-lucide [name]="g.icon" [size]="18" />
                        <span class="manila-row__title">{{ g.topic }}</span>
                      </span>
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
          @if (isRichText(v.notes)) {
            <!-- Notes written on the web are rich text; Angular sanitizes the HTML. -->
            <div class="manila-card manila-card--pad t-body t-rich" [innerHTML]="v.notes"></div>
          } @else {
            <div class="manila-card manila-card--pad t-body t-pre">{{ v.notes }}</div>
          }
        }

        @if (error()) {
          <p class="manila-error">{{ error() }}</p>
        }
        @if (canMarkDone() && markDoneFrom(); as day) {
          <p class="manila-note">You can mark this done on {{ day }}.</p>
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
export class VisitDetailPage implements ViewWillEnter {
  private readonly visitsService = inject(VisitsService);
  private readonly stays = inject(StaysService);
  private readonly messagesService = inject(PropertyMessagesService);
  private readonly alerts = inject(AlertController);
  private readonly toasts = inject(ToastController);
  private readonly router = inject(Router);
  private readonly modals = inject(ModalController);
  private readonly id = inject(ActivatedRoute).snapshot.paramMap.get('id') ?? '';

  /** Property guide list inside the visit card; collapsed until opened. */
  readonly guideOpen = signal(false);

  readonly resolveAssetUrl = resolveAssetUrl;
  readonly clockLabel = clockLabel;
  readonly visitDayLabel = visitDayLabel;
  readonly visitWhen = visitWhen;

  readonly visit = signal<VisitDetail | null>(null);
  private readonly messageTopics = signal<PropertyTopic[]>([]);

  readonly messageUnreadCount = computed(() => {
    const v = this.visit();
    if (!v) return 0;
    return propertyMessageBadge(this.messageTopics(), v.clientId, { visitId: v.id }).count;
  });

  readonly messageUnreadUrgent = computed(() => {
    const v = this.visit();
    if (!v) return false;
    return propertyMessageBadge(this.messageTopics(), v.clientId, { visitId: v.id }).urgent;
  });
  readonly loadError = signal<string | null>(null);
  readonly error = signal<string | null>(null);
  readonly busy = signal(false);

  readonly canMarkDone = computed(() => {
    const v = this.visit();
    return !!v && v.canWork && !!v.teamMember && (v.status === 'SCHEDULED' || v.status === 'IN_PROGRESS');
  });
  /** A service on a later day can't be marked done yet (the server refuses too): that day, e.g. "Sun, Dec 20". */
  readonly markDoneFrom = computed(() => {
    const v = this.visit();
    if (!v) return null;
    const timeZone = v.timezone || undefined;
    const day = (at: Date) => new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(at);
    const start = new Date(v.startAt);
    if (day(new Date()) >= day(start)) return null;
    return new Intl.DateTimeFormat('en-US', { timeZone, weekday: 'short', month: 'short', day: 'numeric' }).format(start);
  });

  ionViewWillEnter(): void {
    void this.load();
  }

  async refresh(event: RefresherCustomEvent): Promise<void> {
    await this.load();
    await event.target.complete();
  }

  formAnswered(f: VisitLogForm): boolean {
    return visitFormAnswered(f);
  }

  /** Submitted checklist with at least one answer saved. */
  formDone(f: VisitLogForm): boolean {
    return !!f.submittedAt && visitFormAnswered(f);
  }

  formStatus(f: VisitLogForm): string {
    if (f.submittedAt) return visitFormAnswered(f) ? 'Done' : 'Submitted — no answers saved';
    return f.recordId ? 'In progress' : 'Not started';
  }

  /** "4:00 PM today" or "4:00 PM Fri, Dec 4". */
  nextCheckInLabel(date: string, time: string): string {
    const v = this.visit();
    const visitDay = v ? new Intl.DateTimeFormat('en-CA', { timeZone: v.timezone }).format(new Date(v.startAt)) : '';
    const day = date === visitDay ? 'same day' : new Date(`${date}T12:00:00`).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
    return `${clockLabel(time)} ${day}`;
  }

  /** "Fri, Dec 4, 11:00 AM – 2:00 PM" or an all-day label. */
  visitWhenLine(v: VisitDetail): string {
    const day = visitDayLabel(v.startAt, v.timezone);
    if (v.allDay) return `${day} · Sometime today`;
    return `${day}, ${visitWhen(v)}`;
  }

  onAddToCalendar(): void {
    const v = this.visit();
    if (v) void this.addToCalendar(v);
  }

  async addToCalendar(v: VisitDetail): Promise<void> {
    const outcome = await addVisitToDeviceCalendar(v);
    if (outcome === 'denied') {
      await this.toast('Calendar access is off. Turn it on in Settings to add this service.');
    } else if (outcome === 'failed') {
      await this.toast('Could not open the calendar. Try again.');
    }
  }

  async openGuideEntry(entry: PropertyGuideItem): Promise<void> {
    const modal = await this.modals.create({
      component: PropertyGuideEntrySheet,
      componentProps: { entry },
      ...bottomSheet({ height: 0.5, expandToFull: true }),
    });
    blurOnClose(modal);
    await modal.present();
  }

  /** Apple Maps on iPhone, Google Maps elsewhere. */
  /** Notes saved from the web's editor are HTML; ones typed elsewhere are plain text with line breaks. */
  isRichText(notes: string): boolean {
    return /<\/?[a-z][^>]*>/i.test(notes);
  }

  mapsUrl(address: string): string {
    const q = encodeURIComponent(address);
    return Capacitor.getPlatform() === 'ios' ? `https://maps.apple.com/?q=${q}` : `https://www.google.com/maps/search/?api=1&query=${q}`;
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
      const what = pay ? `It goes on your timesheet as ${hoursLabel(planned)}${pay.amount != null ? `, ${money(pay.amount)} flat` : ' at your per-service rate'}.` : '';
      const alert = await this.alerts.create({
        header: 'Mark this service done?',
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
      const visit = await this.visitsService.getWithOccupancy(this.id);
      let guide = visit.guide ?? [];
      if (visit.property) {
        try {
          guide = await firstValueFrom(this.stays.guide(visit.clientId));
        } catch {
          /* keep guide from GET /visits/:id */
        }
      }
      const topics = await firstValueFrom(this.messagesService.topics(visit.clientId, visit.id)).catch(
        () => [] as PropertyTopic[],
      );
      this.visit.set({ ...visit, guide });
      this.messageTopics.set(topics);
      this.loadError.set(null);
    } catch (err) {
      this.loadError.set(apiErrorMessage(err, 'this service'));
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

function visitFormAnswered(f: VisitLogForm): boolean {
  for (const s of f.sections) {
    for (const q of s.fields) {
    if (q.type === 'CONTENT' || q.type === 'GROUP') continue;
    const v = f.values[q.id];
    if (q.type === 'TOGGLE') {
      if (v === true || v === false) return true;
    } else if (v !== null && v !== undefined && v !== '' && !(Array.isArray(v) && !v.length)) return true;
    }
  }
  return false;
}

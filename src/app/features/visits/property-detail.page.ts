import { Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { Capacitor } from '@capacitor/core';
import { firstValueFrom } from 'rxjs';
import {
  IonContent,
  IonRefresher,
  IonRefresherContent,
  ModalController,
  RefresherCustomEvent,
  ViewWillEnter,
} from '@ionic/angular/standalone';
import { LucideAngularModule } from 'lucide-angular';
import { resolveAssetUrl } from '../../core/asset-url.util';
import { PropertyGuideItem, PropertyTopic } from '../../core/models';
import { PropertyMessagesService } from '../../core/property-messages.service';
import {
  RentalProperty,
  StaysService,
  nextCheckInFromStays,
  propertyAddressLine,
  propertyOccupiedToday,
  todayDateKey,
} from '../../core/stays.service';
import { DetailHeaderComponent } from '../../shared/detail-header.component';
import { DynamicLucideComponent } from '../../shared/dynamic-lucide.component';
import { apiErrorMessage } from '../../shared/initials';
import { blurOnClose, bottomSheet } from '../../shared/sheets/bottom-sheet';
import { PropertyGuideEntrySheet } from './property-guide-entry.sheet';
import { PropertyMessagesRowComponent } from './property-messages-row.component';
import { propertyMessageBadge } from './property-messages.util';
import { clockLabel } from './visits.util';

const AHEAD_DAYS = 90;

/**
 * Property-only drill-in for crew: photo, access times, messages and property guide — no visit checklist.
 * Reachable from the Visits home property bar when they have no visit that day.
 */
@Component({
  selector: 'app-property-detail',
  imports: [
    LucideAngularModule,
    DetailHeaderComponent,
    DynamicLucideComponent,
    PropertyMessagesRowComponent,
    IonContent,
    IonRefresher,
    IonRefresherContent,
  ],
  template: `
    <app-detail-header backHref="/tabs/visits"></app-detail-header>
    <ion-content class="manila-list-content">
      <ion-refresher slot="fixed" (ionRefresh)="refresh($event)"><ion-refresher-content></ion-refresher-content></ion-refresher>

      @if (property(); as prop) {
        <div class="manila-photo-frame">
          @if (prop.photoUrl; as photo) {
            <img class="manila-photo manila-photo--lg" [src]="resolveAssetUrl(photo, 'md')" alt="" loading="lazy" />
          } @else {
            <span class="manila-photo manila-photo--lg"><i-lucide name="house" [size]="32"></i-lucide></span>
          }
          @if (occupied()) {
            <span class="manila-photo-badge manila-chip">Occupied</span>
          }
        </div>

        <div class="manila-hero">
          <div class="manila-hero-head">
            <h1>{{ prop.clientName }}</h1>
            @if (address(); as address) {
              <a class="manila-chip manila-chip--outline" [href]="mapsUrl(address)"
                ><i-lucide name="map-pin" [size]="14"></i-lucide>Directions</a
              >
            }
          </div>
        </div>

        <div class="manila-card manila-card--pad manila-facts-panel">
          <div class="manila-facts manila-facts--inline">
            <div>Check-out<span class="manila-facts__value">{{ clockLabel(prop.checkOutTime) }}</span></div>
            @if (nextCheckIn()?.partySize != null) {
              <div>
                Party size<span class="manila-facts__value"
                  >{{ nextCheckIn()!.partySize }} {{ nextCheckIn()!.partySize === 1 ? 'guest' : 'guests' }}</span
                >
              </div>
            }
            <div>
              Next check-in<span class="manila-facts__value">{{
                nextCheckIn() ? nextCheckInLabel(nextCheckIn()!.date, nextCheckIn()!.time) : 'None booked'
              }}</span>
            </div>
          </div>
        </div>

        <div class="manila-card">
          <app-property-messages-row
            [clientId]="clientId"
            [unreadCount]="messageUnreadCount()"
            [unreadUrgent]="messageUnreadUrgent()"
          ></app-property-messages-row>
        </div>

        @if (guide().length) {
          <div class="manila-card manila-guide-card" [class.is-open]="guideOpen()">
            <button
              type="button"
              class="manila-row manila-guide-accordion-head"
              (click)="guideOpen.set(!guideOpen())"
              [attr.aria-expanded]="guideOpen()"
            >
              <i-lucide name="chevron-down" [size]="20" aria-hidden="true"></i-lucide>
              <span class="manila-row__text">
                <span class="manila-row__title">Property guide</span>
              </span>
              <span class="count-badge count-badge--muted">{{ guide().length }}</span>
            </button>
            @if (guideOpen()) {
              @for (g of guide(); track g.id ?? $index) {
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
      } @else if (loadError()) {
        <div class="manila-state"><p>{{ loadError() }}</p></div>
      } @else {
        <div class="manila-state"><p>Loading…</p></div>
      }
    </ion-content>
  `,
})
export class PropertyDetailPage implements ViewWillEnter {
  private readonly stays = inject(StaysService);
  private readonly messagesService = inject(PropertyMessagesService);
  private readonly modals = inject(ModalController);
  readonly clientId = inject(ActivatedRoute).snapshot.paramMap.get('clientId') ?? '';

  readonly guideOpen = signal(false);
  readonly resolveAssetUrl = resolveAssetUrl;
  readonly clockLabel = clockLabel;

  readonly property = signal<RentalProperty | null>(null);
  readonly guide = signal<PropertyGuideItem[]>([]);
  readonly occupied = signal(false);
  readonly nextCheckIn = signal<{ date: string; time: string; partySize: number | null } | null>(null);
  private readonly messageTopics = signal<PropertyTopic[]>([]);
  readonly loadError = signal<string | null>(null);

  readonly address = computed(() => propertyAddressLine(this.property()?.address));

  readonly messageUnreadCount = computed(() =>
    propertyMessageBadge(this.messageTopics(), this.clientId).count,
  );
  readonly messageUnreadUrgent = computed(() =>
    propertyMessageBadge(this.messageTopics(), this.clientId).urgent,
  );

  ionViewWillEnter(): void {
    void this.load();
  }

  async refresh(event: RefresherCustomEvent): Promise<void> {
    await this.load();
    await event.target.complete();
  }

  nextCheckInLabel(date: string, time: string): string {
    const today = todayDateKey(this.property()?.timezone);
    const day =
      date === today
        ? 'today'
        : new Date(`${date}T12:00:00`).toLocaleDateString(undefined, {
            weekday: 'short',
            month: 'short',
            day: 'numeric',
          });
    return `${clockLabel(time)} ${day}`;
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

  mapsUrl(address: string): string {
    const q = encodeURIComponent(address);
    return Capacitor.getPlatform() === 'ios'
      ? `https://maps.apple.com/?q=${q}`
      : `https://www.google.com/maps/search/?api=1&query=${q}`;
  }

  private async load(): Promise<void> {
    if (!this.clientId) {
      this.loadError.set('Property not found');
      return;
    }
    try {
      const prop = await firstValueFrom(this.stays.property(this.clientId));
      if (!prop) {
        this.property.set(null);
        this.loadError.set('Property not found');
        return;
      }
      const today = todayDateKey(prop.timezone);
      const ahead = new Date(`${today}T12:00:00`);
      ahead.setDate(ahead.getDate() + AHEAD_DAYS);
      const to = ahead.toISOString().slice(0, 10);
      const [guide, topics, dayStays, aheadStays] = await Promise.all([
        firstValueFrom(this.stays.guide(this.clientId)).catch(() => [] as PropertyGuideItem[]),
        firstValueFrom(this.messagesService.topics(this.clientId)).catch(() => [] as PropertyTopic[]),
        firstValueFrom(this.stays.listForDay(this.clientId, today)).catch(() => []),
        firstValueFrom(this.stays.list(today, to, this.clientId)).catch(() => []),
      ]);
      this.property.set(prop);
      this.guide.set(guide);
      this.messageTopics.set(topics);
      this.occupied.set(propertyOccupiedToday(dayStays, today));
      this.nextCheckIn.set(nextCheckInFromStays(aheadStays, today, prop.checkInTime));
      this.loadError.set(null);
    } catch (err) {
      this.property.set(null);
      this.loadError.set(apiErrorMessage(err, 'this property'));
    }
  }
}

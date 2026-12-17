import { Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Capacitor } from '@capacitor/core';
import { firstValueFrom } from 'rxjs';
import {
  IonContent,
  IonLabel,
  IonRefresher,
  IonRefresherContent,
  IonSegment,
  IonSegmentButton,
  RefresherCustomEvent,
  ViewWillEnter,
} from '@ionic/angular/standalone';
import { LucideAngularModule } from 'lucide-angular';
import { DetailHeaderComponent } from '../../shared/detail-header.component';
import { Visit } from '../../core/models';
import { RentalPropertyDetail, StaysService, propertyAddressLine } from '../../core/stays.service';
import { VisitsService } from '../../core/visits.service';
import { resolveAssetUrl } from '../../core/asset-url.util';
import { apiErrorMessage } from '../../shared/initials';
import { clockLabel, visitDayLabel, visitDayTile, visitTime, visitWhen } from '../visits/visits.util';
import { PropertyCalendarPanelComponent } from './property-calendar-panel.component';

type Tab = 'details' | 'calendar' | 'visits';

@Component({
  selector: 'app-property-office',
  imports: [
    RouterLink,
    LucideAngularModule,
    DetailHeaderComponent,
    PropertyCalendarPanelComponent,
    IonContent,
    IonRefresher,
    IonRefresherContent,
    IonSegment,
    IonSegmentButton,
    IonLabel,
  ],
  template: `
    <app-detail-header [backHref]="'/tabs/properties'" [title]="property()?.clientName"></app-detail-header>
    <ion-content class="manila-list-content">
      <ion-refresher slot="fixed" (ionRefresh)="refresh($event)"><ion-refresher-content></ion-refresher-content></ion-refresher>

      @if (property(); as prop) {
        <div class="manila-segment manila-page-pad">
          <ion-segment [value]="tab()" (ionChange)="setTab($any($event).detail.value)">
            <ion-segment-button value="details"><ion-label>Details</ion-label></ion-segment-button>
            <ion-segment-button value="calendar"><ion-label>Calendar</ion-label></ion-segment-button>
            <ion-segment-button value="visits"><ion-label>Services</ion-label></ion-segment-button>
          </ion-segment>
        </div>

        @if (tab() === 'details') {
          <div class="manila-photo-frame">
            @if (prop.photoUrl; as photo) {
              <img class="manila-photo manila-photo--lg" [src]="resolveAssetUrl(photo, 'md')" alt="" loading="lazy" />
            } @else {
              <span class="manila-photo manila-photo--lg"><i-lucide name="house" [size]="32"></i-lucide></span>
            }
          </div>

          <div class="manila-hero">
            <div class="manila-hero-head">
              <h1>{{ prop.clientName }}</h1>
              @if (address(); as addr) {
                <a class="manila-chip manila-chip--outline" [href]="mapsUrl(addr)"
                  ><i-lucide name="map-pin" [size]="14"></i-lucide>Directions</a
                >
              }
            </div>
            @if (prop.owner; as owner) {
              <div class="manila-chip-row">
                <a class="manila-chip manila-chip--outline" [routerLink]="['/tabs/accounts', owner.id]">
                  <i-lucide name="building-2" [size]="14"></i-lucide>Owner · {{ owner.name }}
                </a>
              </div>
            }
          </div>

          <div class="manila-card manila-card--pad manila-facts-panel">
            <div class="manila-facts manila-facts--inline">
              @if (prop.propertyType) {
                <div>Type<span class="manila-facts__value">{{ formatType(prop.propertyType) }}</span></div>
              }
              <div>Check-in<span class="manila-facts__value">{{ clockLabel(prop.checkInTime) }}</span></div>
              <div>Check-out<span class="manila-facts__value">{{ clockLabel(prop.checkOutTime) }}</span></div>
              <div>Time zone<span class="manila-facts__value t-caption">{{ prop.timezone }}</span></div>
            </div>
          </div>

          @if (hasGuestContact(prop)) {
            <div class="manila-section-head">Guest contact</div>
            <div class="manila-card manila-card--pad manila-facts-panel">
              <div class="manila-facts">
                @if (prop.contactWebsiteUrl; as url) {
                  <div>
                    Website<span class="manila-facts__value"><a class="t-body" [href]="url">{{ hostLabel(url) }}</a></span>
                  </div>
                }
                @if (prop.contactEmail) {
                  <div>
                    Email<span class="manila-facts__value"><a class="t-body" [href]="'mailto:' + prop.contactEmail">{{ prop.contactEmail }}</a></span>
                  </div>
                }
                @if (prop.contactPhone) {
                  <div>
                    Phone<span class="manila-facts__value"><a class="t-body" [href]="'tel:' + prop.contactPhone">{{ prop.contactPhone }}</a></span>
                  </div>
                }
                @if (prop.contactTextPhone) {
                  <div>
                    Text<span class="manila-facts__value"><a class="t-body" [href]="'sms:' + prop.contactTextPhone">{{ prop.contactTextPhone }}</a></span>
                  </div>
                }
                @if (prop.contactTextingOk) {
                  <p class="t-secondary t-muted">Guests may text this property.</p>
                }
              </div>
            </div>
          }

          @if (address(); as addr) {
            <div class="manila-section-head">Address</div>
            <div class="manila-card manila-card--pad t-body">{{ addr }}</div>
          }
        } @else if (tab() === 'calendar') {
          <app-property-calendar-panel [clientId]="clientId"></app-property-calendar-panel>
        } @else {
          @if (visitsLoading()) {
            <div class="manila-state"><p>Loading services…</p></div>
          } @else if (visitsError()) {
            <div class="manila-state"><p>{{ visitsError() }}</p></div>
          } @else if (!visits().length) {
            <div class="manila-state">
              <h2>No services in this range</h2>
              <p>Nothing scheduled in the next few months.</p>
            </div>
          } @else {
            <div class="manila-card">
              @for (v of visits(); track v.id) {
                <a class="manila-row" [routerLink]="['/tabs/visits', v.id]">
                  <span class="manila-tile manila-tile--date">
                    <span>{{ visitDayTile(v.startAt, v.timezone).weekday }}</span>
                    <span>{{ visitDayTile(v.startAt, v.timezone).day }}</span>
                  </span>
                  <span class="manila-row__text">
                    <span class="manila-row__title">{{ v.visitType.name }}</span>
                    <span class="manila-row__sub"
                      >{{ visitDayLabel(v.startAt, v.timezone) }} ·
                      {{ v.allDay ? visitWhen(v) : visitTime(v.startAt, v.timezone) }} ·
                      {{ v.teamMember?.name ?? 'Open' }}</span
                    >
                  </span>
                  <i-lucide name="chevron-right" [size]="18" class="t-muted"></i-lucide>
                </a>
              }
            </div>
          }
        }
      } @else if (loadError()) {
        <div class="manila-state"><p>{{ loadError() }}</p></div>
      } @else {
        <div class="manila-state"><p>Loading…</p></div>
      }
    </ion-content>
  `,
})
export class PropertyOfficePage implements ViewWillEnter {
  private readonly stays = inject(StaysService);
  private readonly visitsService = inject(VisitsService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  readonly clientId = this.route.snapshot.paramMap.get('clientId') ?? '';

  readonly resolveAssetUrl = resolveAssetUrl;
  readonly clockLabel = clockLabel;
  readonly visitDayLabel = visitDayLabel;
  readonly visitDayTile = visitDayTile;
  readonly visitTime = visitTime;
  readonly visitWhen = visitWhen;

  readonly property = signal<RentalPropertyDetail | null>(null);
  readonly loadError = signal<string | null>(null);
  readonly tab = signal<Tab>('details');
  readonly visits = signal<Visit[]>([]);
  readonly visitsLoading = signal(false);
  readonly visitsError = signal<string | null>(null);
  private visitsLoaded = false;

  readonly address = computed(() => propertyAddressLine(this.property()?.address));

  constructor() {
    // The segment lives in the address (?tab=calendar|visits), so Back steps from Calendar or Services to Details, and
    // back from a service lands on Services again.
    this.route.queryParamMap.pipe(takeUntilDestroyed()).subscribe((q) => {
      const t = q.get('tab');
      const next: Tab = t === 'calendar' || t === 'visits' ? t : 'details';
      this.tab.set(next);
      if (next === 'visits') void this.loadVisits();
    });
  }

  ionViewWillEnter(): void {
    void this.loadProperty();
    // Back from a service: reload, it may have moved or been done.
    if (this.tab() === 'visits') {
      this.visitsLoaded = false;
      void this.loadVisits();
    }
  }

  setTab(value: Tab): void {
    if (value !== 'details' && value !== 'calendar' && value !== 'visits') return;
    if (value === this.tab()) return;
    void this.router.navigate([], { relativeTo: this.route, queryParams: { tab: value === 'details' ? null : value }, queryParamsHandling: 'merge' });
  }

  async refresh(event: RefresherCustomEvent): Promise<void> {
    await this.loadProperty();
    if (this.tab() === 'visits') {
      this.visitsLoaded = false;
      await this.loadVisits();
    }
    await event.target.complete();
  }

  formatType(raw: string): string {
    return raw.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  }

  hasGuestContact(p: RentalPropertyDetail): boolean {
    return !!(
      p.contactWebsiteUrl ||
      p.contactEmail ||
      p.contactPhone ||
      p.contactTextPhone ||
      p.contactTextingOk
    );
  }

  hostLabel(url: string): string {
    try {
      return new URL(url).host;
    } catch {
      return url;
    }
  }

  mapsUrl(address: string): string {
    const q = encodeURIComponent(address);
    return Capacitor.getPlatform() === 'ios' ? `https://maps.apple.com/?q=${q}` : `https://www.google.com/maps/search/?api=1&query=${q}`;
  }

  private async loadProperty(): Promise<void> {
    try {
      const prop = await firstValueFrom(this.stays.property(this.clientId));
      if (!prop) {
        this.loadError.set('Property not found.');
        this.property.set(null);
        return;
      }
      this.property.set(prop);
      this.loadError.set(null);
    } catch (err) {
      this.loadError.set(apiErrorMessage(err, 'this property'));
    }
  }

  private async loadVisits(): Promise<void> {
    if (this.visitsLoaded) return;
    this.visitsLoading.set(true);
    try {
      const from = new Date();
      from.setHours(0, 0, 0, 0);
      from.setDate(from.getDate() - 7);
      const to = new Date(from);
      to.setDate(to.getDate() + 97);
      const list = await firstValueFrom(this.visitsService.list(from, to, this.clientId));
      this.visits.set(list.filter((v) => v.status !== 'CANCELLED'));
      this.visitsError.set(null);
      this.visitsLoaded = true;
    } catch (err) {
      this.visitsError.set(apiErrorMessage(err, 'visits'));
    } finally {
      this.visitsLoading.set(false);
    }
  }
}
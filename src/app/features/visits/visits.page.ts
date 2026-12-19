import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { IonContent, IonRefresher, IonRefresherContent, RefresherCustomEvent } from '@ionic/angular/standalone';
import { LucideAngularModule } from 'lucide-angular';
import { MainHeaderComponent } from '../../shared/main-header.component';
import { SkeletonListComponent } from '../../shared/skeleton-list.component';
import { AuthService } from '../../core/auth.service';
import { TenantService } from '../../core/tenant.service';
import { VisitsService } from '../../core/visits.service';
import { Invoice, PropertyTopic, Visit, VisitDetail, canUseArea, money } from '../../core/models';
import { MoneyService } from '../../core/money.service';
import { PropertyMessagesService } from '../../core/property-messages.service';
import { CalendarStay, RentalProperty, StaysService } from '../../core/stays.service';
import { ALL_UNBILLED_FROM, localToday } from '../money/invoice.util';
import { CalDay, addDays, calDayAria, calStayClass, calendarDays, todayKey } from './calendar.util';
import { CalendarService } from '../../shared/calendar/calendar.service';
import { WeekStripComponent } from '../../shared/week-strip/week-strip.component';
import { isoDow, isoToDate, isoWeekStart, weekRangeLabel } from '../../shared/week-strip/week-strip.util';
import { resolveAssetUrl } from '../../core/asset-url.util';
import { apiErrorMessage, initials, personColor } from '../../shared/initials';
import { PickerService } from '../../shared/sheets/picker.service';
import { propertyMessageBadge } from './property-messages.util';
import { PropertyMessagesRowComponent } from './property-messages-row.component';
import { clockLabel, hoursLabel, plannedMinutes, visitDay, visitDayLabel, visitDayTile, visitTime, visitWhen } from './visits.util';
import { formatBusinessMomentDay, formatDay } from '../../core/dates';

const AHEAD_DAYS = 21;

function selectedPropertyStorageKey(userId: string): string {
  return `manila.crew.selectedProperty.${userId}`;
}

/**
 * The crew's home. Property context (week rental calendar + property bar) is for the selected
 * assigned property; today's visits, attention messages and money stay global so work at another
 * house is never hidden. Property info is reachable without a visit via the bar under the calendar.
 */
@Component({
  selector: 'app-visits',
  imports: [
    RouterLink,
    LucideAngularModule,
    MainHeaderComponent,
    SkeletonListComponent,
    WeekStripComponent,
    PropertyMessagesRowComponent,
    IonContent,
    IonRefresher,
    IonRefresherContent,
  ],
  template: `
    <app-main-header title="Services"></app-main-header>
    <ion-content class="manila-list-content">
      <ion-refresher slot="fixed" (ionRefresh)="refresh($event)"><ion-refresher-content></ion-refresher-content></ion-refresher>

      @if (loading()) {
        <app-skeleton-list [rows]="4"></app-skeleton-list>
      } @else if (error()) {
        <div class="manila-state">
          <div class="manila-state-icon"><i-lucide name="cloud-off" [size]="26"></i-lucide></div>
          <h2>Services did not load</h2>
          <p>{{ error() }}</p>
        </div>
      } @else {
        @if (selectedProperty(); as prop) {
          <div class="week-strip-top">
            @if (canSwitchProperty()) {
              <button type="button" class="week-property-switch manila-page-pad" (click)="pickProperty()">
                @if (prop.photoUrl; as photo) {
                  <span class="manila-avatar manila-avatar--sm property-avatar-lead">
                    <img [src]="resolveAssetUrl(photo, 'sm')" alt="" loading="lazy" />
                  </span>
                }
                <span class="t-caption t-muted">{{ prop.clientName }}</span>
                <i-lucide name="chevrons-up-down" [size]="16" class="t-muted" aria-hidden="true"></i-lucide>
              </button>
            }
            <app-week-strip
              [calendar]="true"
              [rangeLabel]="stripWeekRange()"
              [days]="weekStripDays()"
              [prevDays]="weekStripPrevDays()"
              [nextDays]="weekStripNextDays()"
              (goToday)="goWeekToday()"
              (openCalendar)="pickWeekFromCalendar()"
              (prevWeek)="shiftWeek(-1)"
              (nextWeek)="shiftWeek(1)"
              (daySelect)="pickWeekDay($event)"
            ></app-week-strip>
          </div>

          <div class="manila-card">
            <a class="manila-row" [routerLink]="['/tabs/visits/properties', prop.clientId]">
              @if (prop.photoUrl; as photo) {
                <span class="manila-avatar property-avatar-lead">
                  <img [src]="resolveAssetUrl(photo, 'sm')" alt="" loading="lazy" />
                </span>
              } @else {
                <span class="manila-tile"><i-lucide name="house" [size]="18"></i-lucide></span>
              }
              <span class="manila-row__text">
                <span class="manila-row__title">{{ prop.clientName }}</span>
                <span class="manila-row__sub">Property guide, messages &amp; access</span>
              </span>
              <i-lucide name="chevron-right" [size]="18" class="t-muted"></i-lucide>
            </a>
          </div>
        }

        @if (weekContainsToday() && next(); as v) {
          <div class="manila-section-head">{{ visitDayLabel(v.startAt, v.timezone) }}</div>
          <a class="manila-card next-visit" [routerLink]="['/tabs/visits', v.id]">
            @if (nextDetail()?.property; as prop) {
              <div class="manila-photo-frame">
                @if (prop.photoUrl; as photo) {
                  <img class="manila-photo" [src]="resolveAssetUrl(photo, 'md')" alt="" loading="lazy" />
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

        @if (weekContainsToday() && today().length) {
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

        @if (weekVisitsList().length) {
          <div class="manila-card">
            @for (v of weekVisitsList(); track v.id) {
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
        } @else if (selectedProperty() && !weekVisits().length) {
          <div class="manila-card">
            <div class="manila-row">
              <span class="manila-tile manila-tile--muted"><i-lucide name="calendar" [size]="18"></i-lucide></span>
              <span class="manila-row__text">
                <span class="manila-row__title">No services this week</span>
              </span>
            </div>
          </div>
        }

        @if (showMessagesSection() && messagesEntry(); as mp) {
          <div class="manila-card">
            <!-- Urgent topics that aren't resolved stay here until someone resolves them. -->
            @for (t of messages(); track t.id) {
              <a class="manila-row is-urgent" [class.is-unread]="t.unread" [routerLink]="['/tabs/visits/properties', t.clientId, 'messages', t.id]">
                <span class="manila-tile"><i-lucide name="flag" [size]="18"></i-lucide></span>
                <span class="manila-row__text">
                  <span class="manila-row__title">{{ t.title }}</span>
                  <span class="manila-row__sub">@if (t.lastMessage; as lm) { {{ lm.authorName ? lm.authorName + ': ' : '' }}{{ lm.preview }} }</span>
                </span>
                @if (t.unread) { <span class="manila-unread-dot" aria-label="Unread"></span> }
                <span class="manila-avatar-stack manila-avatar-stack--plain" [attr.aria-label]="'In this topic: ' + topicNames(t)">
                  @for (p of t.participants.slice(0, 5); track p.id) {
                    <span class="manila-avatar" [class]="p.avatarUrl ? '' : color(p.id)">
                      @if (p.avatarUrl) { <img [src]="resolveAssetUrl(p.avatarUrl, 'sm')" alt="" loading="lazy" /> } @else { {{ initials(p.name) }} }
                    </span>
                  }
                  @if (t.participants.length > 5) { <span class="manila-avatar manila-avatar--more">+{{ t.participants.length - 5 }}</span> }
                </span>
              </a>
            }
            <!-- Always a way in to the selected property's messages, even when nothing needs you. -->
            <app-property-messages-row
              [clientId]="mp.id"
              title="All messages"
              [subtitle]="mp.name"
              [unreadCount]="messageUnreadCount()"
              [unreadUrgent]="unreadUrgent()"
            ></app-property-messages-row>
          </div>
        }

        @if (showMoney()) {
          <div class="manila-card">
            @if (ready(); as r) {
              <a class="manila-row" routerLink="/tabs/invoices/new" [queryParams]="{ billTo: 'TENANT' }">
                <span class="manila-tile"><i-lucide name="receipt" [size]="18"></i-lucide></span>
                <span class="manila-row__text">
                  <span class="manila-row__title">Ready to invoice: {{ money(r) }}</span>
                  <span class="manila-row__sub">Create an invoice to the business</span>
                </span>
                <i-lucide name="chevron-right" [size]="18" class="t-muted"></i-lucide>
              </a>
            }
            @for (i of unpaid(); track i.id) {
              <a class="manila-row" [routerLink]="['/tabs/invoices', i.id]">
                <span class="manila-tile manila-tile--muted"><i-lucide name="file-text" [size]="18"></i-lucide></span>
                <span class="manila-row__text">
                  <span class="manila-row__title">Invoice {{ i.displayNumber }}: {{ money(i.total) }}</span>
                  <span class="manila-row__sub">Sent {{ shortDate(i.sentAt ?? i.issueDate) }}, not paid yet</span>
                </span>
                <i-lucide name="chevron-right" [size]="18" class="t-muted"></i-lucide>
              </a>
            }
          </div>
        }

        @if (showUnassignedEmpty()) {
          <div class="manila-state">
            <div class="manila-state-icon"><i-lucide name="house" [size]="26"></i-lucide></div>
            <h2>{{ propertiesError() ? 'Properties did not load' : 'No properties yet' }}</h2>
            @if (propertiesError(); as pe) {
              <p>{{ pe }}</p>
              <p class="t-caption t-muted">Pull down to try again.</p>
            } @else {
              <p>When you’re on a property’s crew team, it shows up here with its calendar and property guide.</p>
            }
            @if (tenant.canSwitch()) {
              <p class="t-caption t-muted">On more than one workspace? Open Me → Switch workspace, then pull to refresh.</p>
            }
          </div>
        }
      }
    </ion-content>
  `,
  styles: [
    `
      /* The next service: photo on top, then when, where and the stay times. Only this screen has it. */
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
      /* Week calendar flush to top of content; property bar and services follow. */
      .week-strip-top {
        padding-top: var(--space-2);
        padding-bottom: 0;
        margin-bottom: var(--space-4);
      }
      /* Property switcher: caption + chevrons, not a second header. */
      /* Property photo circles on home: slightly larger than default row avatars. */
      .property-avatar-lead.manila-avatar {
        width: calc(var(--size-avatar) * 1.2);
        height: calc(var(--size-avatar) * 1.2);
      }

      .property-avatar-lead.manila-avatar--sm {
        width: calc(var(--size-avatar-sm) * 1.2);
        height: calc(var(--size-avatar-sm) * 1.2);
      }

      .week-property-switch {
        display: inline-flex;
        align-items: center;
        gap: var(--space-2);
        margin: 0 0 var(--space-2);
        padding: 0;
        border: 0;
        background: transparent;
        color: inherit;
        font: inherit;
        cursor: pointer;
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
  private readonly calendar = inject(CalendarService);
  private readonly picker = inject(PickerService);
  private readonly messagesService = inject(PropertyMessagesService);
  private readonly staysService = inject(StaysService);
  private readonly moneyService = inject(MoneyService);
  readonly tenant = inject(TenantService);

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
  readonly propertiesError = signal<string | null>(null);
  readonly error = signal<string | null>(null);
  /** Assigned rentals (People). Empty until loaded. */
  readonly properties = signal<RentalProperty[]>([]);
  readonly selectedPropertyId = signal<string | null>(null);
  /** Your topics that need you: urgent and not resolved, or with unread messages. */
  readonly attentionTopics = signal<PropertyTopic[]>([]);
  /** Every topic you see at the Messages row property (for the All messages badge). */
  readonly propertyInboxTopics = signal<PropertyTopic[]>([]);
  /** Urgent topics at properties you're still on (People). */
  readonly messages = computed(() => {
    const ids = this.assignedIds();
    return this.attentionTopics().filter((t) => t.needsAttention && ids.has(t.clientId));
  });
  readonly weekStays = signal<CalendarStay[]>([]);
  readonly weekStart = signal(isoWeekStart());
  readonly weekSelected = signal(todayKey());
  readonly ready = signal<number | null>(null);
  readonly unpaid = signal<Invoice[]>([]);
  readonly initials = initials;
  readonly color = personColor;

  topicNames(t: PropertyTopic): string {
    return t.participants.map((p) => p.name).join(', ');
  }
  readonly money = money;
  readonly showMoney = computed(() => this.ready() != null || this.unpaid().length > 0);

  readonly selectedProperty = computed(() => {
    const id = this.selectedPropertyId();
    if (!id) return null;
    return this.properties().find((p) => p.clientId === id) ?? null;
  });
  readonly canSwitchProperty = computed(() => this.properties().length > 1);

  /** People assignments only — never show work or threads for a property after unlink. */
  private readonly assignedIds = computed(() => new Set(this.properties().map((p) => p.clientId)));

  private readonly mine = computed(() => {
    const me = this.auth.currentUser()?.id;
    const ids = this.assignedIds();
    return this.visits().filter(
      (v) => v.teamMember?.id === me && v.status !== 'CANCELLED' && ids.has(v.clientId),
    );
  });

  /** The next visit still to do today (big card) — any of your properties. */
  readonly next = computed(() => this.mine().find((v) => this.isToday(v) && v.status !== 'COMPLETED') ?? null);
  /** Today's other visits, done ones included. */
  readonly today = computed(() => this.mine().filter((v) => this.isToday(v) && v.id !== this.next()?.id));
  readonly weekContainsToday = computed(() => {
    const start = this.weekStart();
    const end = addDays(start, 6);
    const t = todayKey();
    return t >= start && t <= end;
  });
  readonly weekVisits = computed(() => {
    const start = this.weekStart();
    const end = addDays(start, 6);
    return this.mine()
      .filter((v) => {
        const day = visitDay(v.startAt, v.timezone);
        return day >= start && day <= end;
      })
      .sort((a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime());
  });
  /** Visits in the visible strip week; today hero rows are excluded when this week is the current week. */
  readonly weekVisitsList = computed(() => {
    const all = this.weekVisits();
    if (!this.weekContainsToday()) return all;
    const nextId = this.next()?.id;
    return all.filter((v) => v.id !== nextId && !this.isToday(v));
  });
  /** Messages when something needs you, or when a property is selected (All messages). */
  readonly showMessagesSection = computed(
    () => this.attentionTopics().length > 0 || !!this.selectedProperty(),
  );

  /** All messages always opens the selected property. */
  readonly messagesEntry = computed(() => {
    const prop = this.selectedProperty();
    return prop ? { id: prop.clientId, name: prop.clientName } : null;
  });

  /** All unread messages at the selected property (the All messages badge). */
  readonly messageUnreadCount = computed(() => {
    const id = this.messagesEntry()?.id;
    if (!id) return 0;
    return propertyMessageBadge(this.propertyInboxTopics(), id).count;
  });

  /** Dark coral when unread is in an open urgent topic at that property. */
  readonly unreadUrgent = computed(() => {
    const id = this.messagesEntry()?.id;
    if (!id) return false;
    return propertyMessageBadge(this.propertyInboxTopics(), id).urgent;
  });

  readonly stripWeekRange = computed(() => weekRangeLabel(this.weekStart()));

  readonly weekStripDays = computed(() => this.weekStripDaysForStart(this.weekStart()));
  readonly weekStripPrevDays = computed(() => this.weekStripDaysForStart(addDays(this.weekStart(), -7)));
  readonly weekStripNextDays = computed(() => this.weekStripDaysForStart(addDays(this.weekStart(), 7)));

  private weekStripDaysForStart(start: string) {
    const selected = this.weekSelected();
    const id = this.selectedPropertyId();
    if (!id) return [];
    const days = calendarDays(
      Array.from({ length: 7 }, (_, i) => addDays(start, i)),
      this.weekStays().filter((s) => s.clientId === id),
      this.mine().filter((v) => v.clientId === id),
    );
    return days.map((d) => ({
      id: d.date,
      dow: isoDow(d.date),
      num: d.day,
      isToday: d.isToday,
      isSelected: d.date === selected,
      stayClass: `manila-cal-stay ${calStayClass(d)}`.trim(),
      showDot: d.visits.length > 0,
      ariaLabel: calDayAria(d),
    }));
  }

  /** No People assignment and nothing else on the home stack. */
  readonly showUnassignedEmpty = computed(
    () =>
      !this.selectedProperty() &&
      !this.attentionTopics().length &&
      !this.showMoney() &&
      !this.weekVisitsList().length &&
      !(this.weekContainsToday() && (this.next() || this.today().length)),
  );

  constructor() {
    void this.bootstrap();
  }

  private async bootstrap(): Promise<void> {
    try {
      await this.tenant.syncSession();
    } catch {
      /* visits still load; pull-to-refresh can retry workspace sync */
    }
    await this.load();
  }

  /** Back on home (from a topic, say): refresh messages, stays and money so read and resolved topics update. */
  private entered = false;
  ionViewWillEnter(): void {
    if (this.entered) void this.loadHomeExtras();
    this.entered = true;
  }

  async refresh(event: RefresherCustomEvent): Promise<void> {
    try {
      await this.tenant.syncSession();
      await this.load(false);
    } finally {
      await event.target.complete();
    }
  }

  /** "4:00 PM today" or "4:00 PM Fri, Dec 4". */
  nextCheckInLabel(date: string, time: string): string {
    const day =
      date === this.todayLocal()
        ? 'today'
        : formatDay(date, { weekday: 'short', month: 'short', day: 'numeric' });
    return `${clockLabel(time)} ${day}`;
  }

  async pickProperty(): Promise<void> {
    const list = this.properties();
    if (list.length < 2) return;
    const id = await this.picker.pick({
      title: 'Property',
      selectedId: this.selectedPropertyId(),
      options: list.map((p) => ({ id: p.clientId, label: p.clientName, icon: 'house' })),
    });
    if (id == null) return;
    this.applySelectedProperty(id);
    void this.loadHomeExtras();
  }

  async pickWeekFromCalendar(): Promise<void> {
    const iso = await this.calendar.pick({ rental: true, tapSelect: true, purpose: 'week' });
    if (iso) this.goToWeek(iso);
  }

  goWeekToday(): void {
    this.weekStart.set(isoWeekStart());
    this.weekSelected.set(todayKey());
    void this.load(false);
  }

  shiftWeek(n: number): void {
    const start = addDays(this.weekStart(), n * 7);
    const end = addDays(start, 6);
    this.weekStart.set(start);
    const sel = this.weekSelected();
    const today = todayKey();
    if (sel < start || sel > end) {
      this.weekSelected.set(today >= start && today <= end ? today : start);
    }
    void this.load(false);
  }

  pickWeekDay(iso: string): void {
    this.weekSelected.set(iso);
  }

  private goToWeek(iso: string): void {
    this.weekStart.set(isoWeekStart(isoToDate(iso)));
    this.weekSelected.set(iso);
    void this.load(false);
  }

  /** When an invoice went out (a moment), else its issue day (date-only). */
  shortDate(iso: string): string {
    return formatBusinessMomentDay(iso, { month: 'short', day: 'numeric' });
  }

  private async load(showSpinner = true): Promise<void> {
    if (showSpinner) this.loading.set(true);
    this.error.set(null);
    const from = new Date();
    from.setHours(0, 0, 0, 0);
    const weekEnd = isoToDate(addDays(this.weekStart(), 6));
    weekEnd.setHours(23, 59, 59, 999);
    const aheadEnd = new Date(from.getTime() + AHEAD_DAYS * 86400000);
    const to = weekEnd > aheadEnd ? weekEnd : aheadEnd;
    try {
      const visits = await firstValueFrom(this.visitsService.list(from, to));
      this.visits.set(visits);
      this.propertiesError.set(null);
      let properties: RentalProperty[] = [];
      try {
        properties = await firstValueFrom(this.staysService.properties());
      } catch (err) {
        this.propertiesError.set(apiErrorMessage(err, 'your properties'));
      }
      if (properties.length === 0 && !this.propertiesError()) {
        await this.tenant.ensureWorkspaceWithRentalProperties();
        try {
          properties = await firstValueFrom(this.staysService.properties());
          this.propertiesError.set(null);
        } catch (err) {
          this.propertiesError.set(apiErrorMessage(err, 'your properties'));
        }
      }
      this.properties.set(properties);
      this.resolveSelectedProperty(properties);
      const next = this.next();
      this.nextDetail.set(next ? await this.visitsService.getWithOccupancy(next.id).catch(() => null) : null);
      void this.loadHomeExtras();
    } catch (err) {
      this.error.set(apiErrorMessage(err, 'your services'));
    } finally {
      this.loading.set(false);
    }
  }

  /** Messages, the week's stays and money: each section just stays hidden if its part doesn't load. */
  private async loadHomeExtras(): Promise<void> {
    const user = this.auth.currentUser();
    await Promise.all([
      firstValueFrom(this.messagesService.mine(true))
        .then((list) =>
          this.attentionTopics.set([
            ...list.filter((t) => t.needsAttention),
            ...list.filter((t) => !t.needsAttention),
          ]),
        )
        .catch(() => this.attentionTopics.set([])),
      this.loadWeekStays(),
      ...(canUseArea(user, 'invoices')
        ? [
            firstValueFrom(this.moneyService.invoicePreview('TENANT', ALL_UNBILLED_FROM, localToday()))
              .then((p) => this.ready.set(p.canGenerate && p.subtotal > 0 ? p.subtotal : null))
              .catch(() => this.ready.set(null)),
            firstValueFrom(this.moneyService.invoices())
              .then((list) =>
                this.unpaid.set(
                  list.filter(
                    (i) =>
                      i.status === 'SENT' &&
                      !i.clientId &&
                      (i as Invoice & { createdBy?: { id: string } | null }).createdBy?.id === user?.id,
                  ),
                ),
              )
              .catch(() => this.unpaid.set([])),
          ]
        : []),
    ]);
    await this.loadPropertyInbox();
  }

  /** Full inbox at the selected property — badge counts all unread there. */
  private async loadPropertyInbox(): Promise<void> {
    const clientId = this.messagesEntry()?.id ?? null;
    if (!clientId) {
      this.propertyInboxTopics.set([]);
      return;
    }
    try {
      this.propertyInboxTopics.set(await firstValueFrom(this.messagesService.topics(clientId)));
    } catch {
      this.propertyInboxTopics.set([]);
    }
  }

  private isToday(v: Visit): boolean {
    return visitDay(v.startAt, v.timezone) === visitDay(new Date().toISOString(), v.timezone);
  }

  private todayLocal(): string {
    return visitDay(new Date().toISOString());
  }

  private async loadWeekStays(): Promise<void> {
    const start = addDays(this.weekStart(), -7);
    const end = addDays(this.weekStart(), 13);
    const clientId = this.selectedPropertyId();
    try {
      this.weekStays.set(await firstValueFrom(this.staysService.list(start, end, clientId)));
    } catch {
      this.weekStays.set([]);
    }
  }

  private resolveSelectedProperty(list: RentalProperty[]): void {
    if (!list.length) {
      this.selectedPropertyId.set(null);
      return;
    }
    const userId = this.auth.currentUser()?.id;
    const stored = userId ? localStorage.getItem(selectedPropertyStorageKey(userId)) : null;
    const pick = (stored && list.some((p) => p.clientId === stored) ? stored : null) ?? list[0].clientId;
    this.applySelectedProperty(pick);
  }

  private applySelectedProperty(clientId: string): void {
    this.selectedPropertyId.set(clientId);
    const userId = this.auth.currentUser()?.id;
    if (userId) localStorage.setItem(selectedPropertyStorageKey(userId), clientId);
  }
}

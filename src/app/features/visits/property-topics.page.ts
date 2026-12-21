import { Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { IonContent, IonLabel, IonRefresher, IonRefresherContent, IonSegment, IonSegmentButton, IonSpinner, RefresherCustomEvent } from '@ionic/angular/standalone';
import { LucideAngularModule } from 'lucide-angular';
import { DetailHeaderComponent } from '../../shared/detail-header.component';
import { PropertyMessagesService } from '../../core/property-messages.service';
import { PropertyTopic } from '../../core/models';
import { apiErrorMessage, initials, personColor } from '../../shared/initials';
import { resolveAssetUrl } from '../../core/asset-url.util';
import { businessTodayKey, formatBusinessMoment, getBusinessTimeZone, localDate } from '../../core/dates';

/**
 * A rental property's messages: the topics you're in (you started them or were tagged), urgent ones that aren't resolved
 * first. Opened from a visit it can narrow to that visit's topics, and New starts a topic tied to the visit. Every new
 * topic is about a visit, so New shows only when the list was opened from one.
 */
@Component({
  selector: 'app-property-topics',
  imports: [RouterLink, LucideAngularModule, DetailHeaderComponent, IonContent, IonRefresher, IonRefresherContent, IonSegment, IonSegmentButton, IonLabel, IonSpinner],
  template: `
    <app-detail-header [backHref]="backHref" title="Messages" [primaryLabel]="visitId ? 'New' : undefined" primaryIcon="plus" (primary)="newTopic()"></app-detail-header>
    <ion-content class="manila-list-content">
      <ion-refresher slot="fixed" (ionRefresh)="refresh($event)"><ion-refresher-content></ion-refresher-content></ion-refresher>

      @if (visitId) {
        <div class="manila-segment">
          <ion-segment [value]="scope()" (ionChange)="setScope($any($event).detail.value)">
            <ion-segment-button value="visit"><ion-label>This service</ion-label></ion-segment-button>
            <ion-segment-button value="all"><ion-label>All topics</ion-label></ion-segment-button>
          </ion-segment>
        </div>
      }

      @if (loading()) {
        <div class="manila-state"><ion-spinner name="crescent"></ion-spinner></div>
      } @else if (error()) {
        <div class="manila-state">
          <div class="manila-state-icon"><i-lucide name="cloud-off" [size]="26"></i-lucide></div>
          <h2>Messages did not load</h2>
          <p>{{ error() }}</p>
        </div>
      } @else if (!sorted().length) {
        <div class="manila-state">
          <div class="manila-state-icon"><i-lucide name="message-square" [size]="26"></i-lucide></div>
          <h2>No messages yet</h2>
        </div>
      } @else {
        <div class="manila-card">
          @for (t of sorted(); track t.id) {
            <a class="manila-row" [class.is-urgent]="t.needsAttention" [class.is-unread]="t.unread" [routerLink]="['/tabs/visits/properties', clientId, 'messages', t.id]" [queryParams]="visitId ? { visitId } : {}">
              <span class="manila-row__text">
                <span class="manila-row__title">{{ t.title }}</span>
                <span class="manila-row__sub">
                  @if (t.lastMessage; as lm) { {{ lm.authorName ? lm.authorName + ': ' : '' }}{{ lm.preview }} }
                </span>
              </span>
              @if (t.unread) { <span class="manila-unread-dot" aria-label="Unread"></span> }
              <span class="manila-topic-side">
                <span class="t-caption t-faint">{{ when(t.lastMessageAt) }}</span>
                <span class="manila-avatar-stack manila-avatar-stack--plain" [attr.aria-label]="'In this topic: ' + names(t)">
                  @for (p of t.participants.slice(0, 5); track p.id) {
                    <span class="manila-avatar" [class]="p.avatarUrl ? '' : color(p.id)">
                      @if (p.avatarUrl) { <img [src]="resolveAssetUrl(p.avatarUrl, 'sm')" alt="" loading="lazy" /> } @else { {{ initials(p.name) }} }
                    </span>
                  }
                  @if (t.participants.length > 5) { <span class="manila-avatar manila-avatar--more">+{{ t.participants.length - 5 }}</span> }
                </span>
              </span>
            </a>
          }
        </div>
      }
    </ion-content>
    <button type="button" class="manila-fab" aria-label="New message" (click)="newMessage()"><i-lucide name="plus" [size]="26"></i-lucide></button>
  `,
})
export class PropertyTopicsPage {
  private readonly service = inject(PropertyMessagesService);
  private readonly router = inject(Router);
  private readonly params = inject(ActivatedRoute).snapshot;

  readonly clientId = this.params.paramMap.get('clientId') ?? '';
  /** Opened from a visit: narrow to its topics; a new topic is tied to it. */
  readonly visitId = this.params.queryParamMap.get('visitId');
  readonly backHref = this.visitId ? `/tabs/visits/${this.visitId}` : '/tabs/visits';

  readonly resolveAssetUrl = resolveAssetUrl;
  readonly initials = initials;
  readonly color = personColor;

  readonly scope = signal<'visit' | 'all'>(this.visitId ? 'visit' : 'all');
  readonly topics = signal<PropertyTopic[]>([]);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);

  /** Urgent and not resolved first, then latest activity. */
  readonly sorted = computed(() => {
    const list = this.topics();
    return [...list.filter((t) => t.needsAttention), ...list.filter((t) => !t.needsAttention)];
  });

  /** Back from a topic: reload, so read and resolved topics update. */
  ionViewWillEnter(): void {
    void this.load(!this.topics().length);
  }

  setScope(scope: 'visit' | 'all'): void {
    this.scope.set(scope);
    void this.load();
  }

  names(t: PropertyTopic): string {
    return t.participants.map((p) => p.name).join(', ');
  }

  /** + : a direct message (Messages), the same as the chat bubble's +. */
  newMessage(): void {
    void this.router.navigateByUrl('/tabs/messages/new');
  }

  newTopic(): void {
    if (!this.visitId) return;
    void this.router.navigate(['/tabs/visits/properties', this.clientId, 'messages', 'new'], { queryParams: { visitId: this.visitId } });
  }

  async refresh(event: RefresherCustomEvent): Promise<void> {
    await this.load(false);
    await event.target.complete();
  }

  when(iso: string): string {
    const d = new Date(iso);
    return localDate(d, getBusinessTimeZone()) === businessTodayKey()
      ? formatBusinessMoment(d, { hour: 'numeric', minute: '2-digit' })
      : formatBusinessMoment(d, { month: 'short', day: 'numeric' });
  }

  private async load(spinner = true): Promise<void> {
    if (spinner) this.loading.set(true);
    try {
      this.topics.set(await firstValueFrom(this.service.topics(this.clientId, this.scope() === 'visit' ? this.visitId : null)));
      this.error.set(null);
    } catch (err) {
      this.error.set((err as { status?: number })?.status === 404 ? 'Messages aren’t available yet. Try again later.' : apiErrorMessage(err, 'the messages'));
    } finally {
      this.loading.set(false);
    }
  }
}

import { Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { IonContent, IonRefresher, IonRefresherContent, IonSpinner, IonToggle, RefresherCustomEvent, ViewWillEnter } from '@ionic/angular/standalone';
import { LucideAngularModule } from 'lucide-angular';
import { DetailHeaderComponent } from '../../shared/detail-header.component';
import { MessagesService } from '../../core/messages.service';
import { AuthService } from '../../core/auth.service';
import { Conversation } from '../../core/models';
import { apiErrorMessage, initials, personColor } from '../../shared/initials';
import { resolveAssetUrl } from '../../core/asset-url.util';
import { messageWhen } from './message-when';

/**
 * Messages (the chat icon beside the bell), like the web app: every conversation you're in, in one list with the latest
 * message first. A house marks a conversation about a service. Each row: who it's with (or the service) in bold and the
 * time beside it, the latest message, then everyone in it and the unread count. + starts a direct message. Admins can
 * switch on All conversations to read any of them (they're only notified when tagged).
 */
@Component({
  selector: 'app-messages',
  imports: [RouterLink, LucideAngularModule, DetailHeaderComponent, IonContent, IonRefresher, IonRefresherContent, IonSpinner, IonToggle],
  template: `
    <app-detail-header backHref="/tabs/home" title="Messages"></app-detail-header>
    <ion-content class="manila-list-content">
      <ion-refresher slot="fixed" (ionRefresh)="refresh($event)"><ion-refresher-content></ion-refresher-content></ion-refresher>

      @if (isAdmin()) {
        <div class="manila-card">
          <div class="manila-row">
            <span class="manila-row__text"><span class="manila-row__title">All conversations</span></span>
            <ion-toggle aria-label="All conversations" [checked]="showAll()" (ionChange)="setShowAll($any($event).detail.checked)"></ion-toggle>
          </div>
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
      } @else if (!list().length) {
        <div class="manila-state">
          <div class="manila-state-icon"><i-lucide name="message-circle" [size]="26"></i-lucide></div>
          <h2>No messages yet</h2>
        </div>
      } @else {
        <div class="manila-card">
          @for (c of list(); track c.id) {
            <a class="manila-row" [class.is-urgent]="c.needsAttention" [class.is-unread]="c.unread" [routerLink]="['/tabs/messages', c.id]">
              <span class="manila-tile"><i-lucide [name]="icon(c)" [size]="18"></i-lucide></span>
              <span class="manila-row__text">
                <span class="manila-row__title">{{ c.name }} <span class="t-caption t-faint">{{ when(c.lastMessageAt) }}</span></span>
                @if (c.clientName) { <span class="manila-row__sub">{{ c.clientName }}</span> }
                <span class="manila-row__sub">@if (c.lastMessage; as lm) { {{ lm.authorName ? lm.authorName + ': ' : '' }}{{ lm.preview }} }</span>
              </span>
              <span class="manila-topic-side">
                @if (c.unreadCount > 0) {
                  <span class="count-badge" [class.count-badge--urgent]="c.needsAttention" [class.count-badge--info]="!c.needsAttention">{{ c.unreadCount > 99 ? '99+' : c.unreadCount }}</span>
                }
                <span class="manila-avatar-stack manila-avatar-stack--plain" [attr.aria-label]="'In this conversation: ' + names(c)">
                  @for (p of stack(c); track p.id) {
                    <span class="manila-avatar" [class]="p.avatarUrl ? '' : color(p.id)">
                      @if (p.avatarUrl) { <img [src]="resolveAssetUrl(p.avatarUrl, 'sm')" alt="" loading="lazy" /> } @else { {{ initials(p.name) }} }
                    </span>
                  }
                  @if (c.participants.length > maxStack) { <span class="manila-avatar manila-avatar--more">+{{ c.participants.length - maxStack }}</span> }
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
export class MessagesPage implements ViewWillEnter {
  private readonly service = inject(MessagesService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  readonly resolveAssetUrl = resolveAssetUrl;
  readonly initials = initials;
  readonly color = personColor;
  readonly when = messageWhen;
  readonly maxStack = 4;

  readonly conversations = signal<Conversation[]>([]);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly showAll = signal(false);

  readonly isAdmin = computed(() => this.auth.currentUser()?.role === 'ADMIN');

  /** One list: the latest message first. */
  readonly list = computed(() => [...this.conversations()].sort((a, b) => b.lastMessageAt.localeCompare(a.lastMessageAt)));

  /** Back from a conversation: reload, so read ones and new messages update. */
  ionViewWillEnter(): void {
    void this.load(!this.conversations().length);
  }

  icon(c: Conversation): string {
    if (c.kind !== 'direct') return 'house';
    return c.participants.length > 2 ? 'users' : 'user';
  }

  /** Who's in it, others first (you last). */
  stack(c: Conversation) {
    const me = this.auth.currentUser()?.id;
    return [...c.participants.filter((p) => p.id !== me), ...c.participants.filter((p) => p.id === me)].slice(0, this.maxStack);
  }

  names(c: Conversation): string {
    return c.participants.map((p) => p.name).join(', ');
  }

  setShowAll(on: boolean): void {
    this.showAll.set(on);
    void this.load();
  }

  newMessage(): void {
    void this.router.navigateByUrl('/tabs/messages/new');
  }

  async refresh(event: RefresherCustomEvent): Promise<void> {
    await this.load(false);
    await event.target.complete();
  }

  private async load(spinner = true): Promise<void> {
    if (spinner) this.loading.set(true);
    try {
      this.conversations.set(await firstValueFrom(this.service.list(this.showAll())));
      this.error.set(null);
      void this.service.refreshUnread();
    } catch (err) {
      this.error.set(apiErrorMessage(err, 'your messages'));
    } finally {
      this.loading.set(false);
    }
  }
}

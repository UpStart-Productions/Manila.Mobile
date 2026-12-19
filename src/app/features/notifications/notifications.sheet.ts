import { Component, OnInit, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import {
  IonHeader,
  IonToolbar,
  IonTitle,
  IonButtons,
  IonButton,
  IonContent,
  IonRefresher,
  IonRefresherContent,
  RefresherCustomEvent,
  ModalController,
  IonList,
  IonItem,
  IonItemSliding,
  IonItemOptions,
  IonItemOption,
  IonLabel,
  IonIcon,
} from '@ionic/angular/standalone';
import { LucideAngularModule } from 'lucide-angular';
import { NotificationsService } from '../../core/notifications.service';
import { AppNotification } from '../../core/models';
import { Router } from '@angular/router';
import { Browser } from '@capacitor/browser';
import { notificationTarget } from '../../core/push.service';
import { fadeOutSlidingRow, slidingFromEvent } from '../../shared/swipe-remove';
import { formatBusinessMoment } from '../../core/dates';

/** The bell: same notifications as Manila on the web, newest first. Tapping one marks it read. */
@Component({
  selector: 'app-notifications-sheet',
  imports: [
    LucideAngularModule,
    IonHeader,
    IonToolbar,
    IonTitle,
    IonButtons,
    IonButton,
    IonContent,
    IonRefresher,
    IonRefresherContent,
    IonList,
    IonItem,
    IonItemSliding,
    IonItemOptions,
    IonItemOption,
    IonLabel,
    IonIcon,
  ],
  template: `
    <ion-header>
      <ion-toolbar>
        <ion-buttons slot="start">
          @if (hasUnread()) {
            <ion-button (click)="markAll()">Mark all read</ion-button>
          }
        </ion-buttons>
        <ion-title>Notifications</ion-title>
        <ion-buttons slot="end">
          <ion-button (click)="close()" aria-label="Close"><i-lucide name="x" [size]="24"></i-lucide></ion-button>
        </ion-buttons>
      </ion-toolbar>
    </ion-header>
    <ion-content>
      <ion-refresher slot="fixed" (ionRefresh)="refresh($event)"><ion-refresher-content></ion-refresher-content></ion-refresher>
      @if (loading()) {
        <div class="manila-state"><p>Loading…</p></div>
      } @else if (error()) {
        <div class="manila-state"><p>{{ error() }}</p></div>
      } @else if (!items().length) {
        <div class="manila-state">
          <div class="manila-state-icon"><i-lucide name="bell" [size]="26"></i-lucide></div>
          <h2>No notifications</h2>
          <p>Mentions, assignments and updates show up here.</p>
        </div>
      } @else {
        <ion-list class="notifications-list" lines="full" [inset]="true">
            @for (n of items(); track n.id) {
              <ion-item-sliding>
                <ion-item lines="full" [button]="true" [detail]="false" (click)="read(n)">
                  <span
                    slot="start"
                    class="manila-dot note-dot"
                    [class.is-read]="n.readAt"
                    aria-hidden="true"
                  ></span>
                  <ion-label class="ion-text-wrap">
                    <div [class]="n.readAt ? 't-body' : 't-body-strong'">{{ n.title }}</div>
                    @if (n.body) {
                      <div class="t-secondary t-muted">{{ n.body }}</div>
                    }
                    <div class="t-caption t-faint">{{ when(n.createdAt) }}</div>
                  </ion-label>
                </ion-item>
                <ion-item-options slot="end">
                  <ion-item-option color="danger" aria-label="Remove" (click)="remove(n, $event)">
                    <ion-icon slot="icon-only" name="trash"></ion-icon>
                  </ion-item-option>
                </ion-item-options>
              </ion-item-sliding>
            }
        </ion-list>
      }
    </ion-content>
  `,
  styles: [
    `
      /* Layout-only: unread dot lines up with the title; read rows keep the gutter. */
      .notifications-list {
        margin-top: var(--space-3);
      }
      .note-dot {
        margin-top: var(--space-2);
        background: var(--manila-coral);
      }
      .note-dot.is-read {
        visibility: hidden;
      }
    `,
  ],
})
export class NotificationsSheet implements OnInit {
  private readonly notifications = inject(NotificationsService);
  private readonly modal = inject(ModalController);
  private readonly router = inject(Router);

  readonly items = signal<AppNotification[]>([]);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);

  hasUnread(): boolean {
    return this.items().some((n) => !n.readAt);
  }

  ngOnInit(): void {
    void this.load();
  }

  async refresh(event: RefresherCustomEvent): Promise<void> {
    await this.load();
    await event.target.complete();
  }

  /** Tap: mark it read and go to what it's about (the task, invoice, form results…). */
  async read(n: AppNotification): Promise<void> {
    if (!n.readAt) {
      this.items.update((list) => list.map((x) => (x.id === n.id ? { ...x, readAt: new Date().toISOString() } : x)));
      this.notifications.unread.update((c) => Math.max(0, c - 1));
      void firstValueFrom(this.notifications.markRead(n.id)).catch(() => undefined);
    }
    const target = notificationTarget(n.meta);
    if (!target) return;
    if ('app' in target) {
      await this.modal.dismiss();
      await this.router.navigate(target.app);
    } else {
      // Records the app doesn't have a screen for yet (form results, etc.) open in Manila on the web.
      await Browser.open({ url: target.web });
    }
  }


  async markAll(): Promise<void> {
    const now = new Date().toISOString();
    this.items.update((list) => list.map((x) => ({ ...x, readAt: x.readAt ?? now })));
    await this.notifications.markAllRead().catch(() => undefined);
  }

  /** Swipe → trash: fade out, then dismiss on the server. */
  async remove(n: AppNotification, event: Event): Promise<void> {
    event.stopPropagation();
    const sliding = slidingFromEvent(event);
    await fadeOutSlidingRow(sliding);
    const wasUnread = !n.readAt;
    const snapshot = this.items();
    this.items.update((list) => list.filter((x) => x.id !== n.id));
    if (wasUnread) {
      this.notifications.unread.update((c) => Math.max(0, c - 1));
    }
    try {
      await firstValueFrom(this.notifications.dismiss(n.id));
    } catch {
      this.items.set(snapshot);
      void this.notifications.refreshUnread();
    }
  }

  when(iso: string): string {
    const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
    if (mins < 1) return 'Just now';
    if (mins < 60) return `${mins} min ago`;
    const hours = Math.round(mins / 60);
    if (hours < 24) return `${hours} h ago`;
    return formatBusinessMoment(iso, { month: 'short', day: 'numeric' });
  }

  close(): void {
    void this.modal.dismiss();
  }

  private async load(): Promise<void> {
    try {
      const { notifications } = await firstValueFrom(this.notifications.list());
      this.items.set(notifications);
      this.error.set(null);
      void this.notifications.refreshUnread();
    } catch {
      this.error.set('Notifications did not load. Pull down to try again.');
    } finally {
      this.loading.set(false);
    }
  }
}

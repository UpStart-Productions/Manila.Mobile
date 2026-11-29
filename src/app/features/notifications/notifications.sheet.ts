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
} from '@ionic/angular/standalone';
import { LucideAngularModule } from 'lucide-angular';
import { NotificationsService } from '../../core/notifications.service';
import { AppNotification } from '../../core/models';

/** The bell: same notifications as Manila on the web, newest first. Tapping one marks it read. */
@Component({
  selector: 'app-notifications-sheet',
  imports: [LucideAngularModule, IonHeader, IonToolbar, IonTitle, IonButtons, IonButton, IonContent, IonRefresher, IonRefresherContent],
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
          <ion-button [strong]="true" (click)="close()">Done</ion-button>
        </ion-buttons>
      </ion-toolbar>
    </ion-header>
    <ion-content class="sheet-content">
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
        <div class="manila-card list">
          @for (n of items(); track n.id) {
            <button type="button" class="note" [class.unread]="!n.readAt" (click)="read(n)">
              <span class="dot" aria-hidden="true"></span>
              <span class="text">
                <span class="title">{{ n.title }}</span>
                @if (n.body) {
                  <span class="body">{{ n.body }}</span>
                }
                <span class="when">{{ when(n.createdAt) }}</span>
              </span>
            </button>
          }
        </div>
      }
    </ion-content>
  `,
  styles: [
    `
      .sheet-content {
        --background: var(--manila-page);
      }
      .list {
        margin-top: 0.75rem;
      }
      .note {
        display: flex;
        gap: 0.75rem;
        width: 100%;
        padding: 0.875rem 1rem;
        border: 0;
        border-bottom: 1px solid var(--manila-border);
        background: transparent;
        font: inherit;
        text-align: left;
        color: inherit;
      }
      .note:last-child {
        border-bottom: 0;
      }
      .dot {
        flex: 0 0 auto;
        width: 0.5rem;
        height: 0.5rem;
        margin-top: 0.4rem;
        border-radius: 50%;
        background: transparent;
      }
      .unread .dot {
        background: var(--manila-coral);
      }
      .text {
        display: flex;
        flex-direction: column;
        gap: 0.125rem;
        min-width: 0;
      }
      .title {
        color: var(--manila-navy);
        font-weight: 500;
      }
      .unread .title {
        font-weight: 700;
      }
      .body {
        font-size: 0.875rem;
        color: var(--manila-text-muted);
      }
      .when {
        font-size: 0.75rem;
        color: var(--manila-text-faint);
      }
    `,
  ],
})
export class NotificationsSheet implements OnInit {
  private readonly notifications = inject(NotificationsService);
  private readonly modal = inject(ModalController);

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

  async read(n: AppNotification): Promise<void> {
    if (n.readAt) return;
    this.items.update((list) => list.map((x) => (x.id === n.id ? { ...x, readAt: new Date().toISOString() } : x)));
    this.notifications.unread.update((c) => Math.max(0, c - 1));
    await firstValueFrom(this.notifications.markRead(n.id)).catch(() => undefined);
  }

  async markAll(): Promise<void> {
    const now = new Date().toISOString();
    this.items.update((list) => list.map((x) => ({ ...x, readAt: x.readAt ?? now })));
    await this.notifications.markAllRead().catch(() => undefined);
  }

  when(iso: string): string {
    const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
    if (mins < 1) return 'Just now';
    if (mins < 60) return `${mins} min ago`;
    const hours = Math.round(mins / 60);
    if (hours < 24) return `${hours} h ago`;
    return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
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

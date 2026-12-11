import { effect, Injectable, signal } from '@angular/core';
import { firstValueFrom, Observable } from 'rxjs';
import { Capacitor } from '@capacitor/core';
import { Badge } from '@capawesome/capacitor-badge';
import { ApiService } from './api.service';
import { AppNotification } from './models';

/**
 * In-app notifications (same as the bell in Manila on the web).
 * The bell's unread count is the only source for the number on the app icon: whenever it changes,
 * the icon is set to match. Pushes carry the same count from the server, and local notifications
 * never touch the badge, so the icon and the bell can't drift apart.
 */
@Injectable({ providedIn: 'root' })
export class NotificationsService {
  readonly unread = signal(0);
  /** False until the count has come from the server, so a cold start never wipes the icon to 0. */
  private readonly known = signal(false);

  constructor(private readonly api: ApiService) {
    if (Capacitor.isNativePlatform()) {
      effect(() => {
        if (!this.known()) return;
        const count = this.unread();
        void (count > 0 ? Badge.set({ count }) : Badge.clear()).catch(() => undefined);
      });
    }
  }

  async refreshUnread(): Promise<void> {
    try {
      const { count } = await firstValueFrom(this.api.get<{ count: number }>('/notifications/unread-count'));
      this.unread.set(count);
      this.known.set(true);
    } catch {
      /* keep the last count */
    }
  }

  /** Signed out: nothing on the icon, and don't mirror a stale count until the next sign-in loads one. */
  async clearForSignOut(): Promise<void> {
    this.known.set(false);
    this.unread.set(0);
    if (Capacitor.isNativePlatform()) await Badge.clear().catch(() => undefined);
  }

  list(): Observable<{ notifications: AppNotification[] }> {
    return this.api.get<{ notifications: AppNotification[] }>('/notifications', { limit: 50 });
  }

  markRead(id: string): Observable<unknown> {
    return this.api.patch(`/notifications/${id}/read`);
  }

  /** Removes the notification from the inbox (same as dismiss on the web). */
  dismiss(id: string): Observable<{ ok: boolean }> {
    return this.api.delete(`/notifications/${id}`);
  }

  async markAllRead(): Promise<void> {
    await firstValueFrom(this.api.post('/notifications/read-all'));
    this.unread.set(0);
  }
}

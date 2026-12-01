import { Injectable, signal } from '@angular/core';
import { firstValueFrom, Observable } from 'rxjs';
import { ApiService } from './api.service';
import { AppNotification } from './models';

/** In-app notifications (same as the bell in Manila on the web). */
@Injectable({ providedIn: 'root' })
export class NotificationsService {
  readonly unread = signal(0);

  constructor(private readonly api: ApiService) {}

  async refreshUnread(): Promise<void> {
    try {
      const { count } = await firstValueFrom(this.api.get<{ count: number }>('/notifications/unread-count'));
      this.unread.set(count);
    } catch {
      /* keep the last count */
    }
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

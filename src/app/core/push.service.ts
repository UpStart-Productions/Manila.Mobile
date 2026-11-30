import { Injectable, NgZone, inject } from '@angular/core';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { Capacitor } from '@capacitor/core';
import { Preferences } from '@capacitor/preferences';
import { PushNotifications, type PushNotificationSchema } from '@capacitor/push-notifications';
import { ToastController } from '@ionic/angular/standalone';
import { ApiService } from './api.service';
import { NotificationsService } from './notifications.service';
import { OverlaysService } from './overlays.service';
import { AppVersionService } from './app-version.service';

const TOKEN_KEY = 'manila.push.token';

/**
 * Push notifications on the phone. After login: ask permission (once; iOS remembers the answer),
 * register the device token with the Manila API, and open the right screen when one is tapped.
 * The API sends a push for the same events as the bell, following each person's "Phone" settings.
 */
@Injectable({ providedIn: 'root' })
export class PushService {
  private readonly api = inject(ApiService);
  private readonly router = inject(Router);
  private readonly zone = inject(NgZone);
  private readonly toasts = inject(ToastController);
  private readonly notifications = inject(NotificationsService);
  private readonly overlays = inject(OverlaysService);
  private readonly version = inject(AppVersionService);
  private listening = false;

  get supported(): boolean {
    return Capacitor.isNativePlatform();
  }

  /** Call once signed in. Safe to call on every launch. */
  async start(): Promise<void> {
    if (!this.supported) return;
    try {
      this.listen();
      let perm = await PushNotifications.checkPermissions();
      if (perm.receive === 'prompt' || perm.receive === 'prompt-with-rationale') {
        perm = await PushNotifications.requestPermissions();
      }
      if (perm.receive !== 'granted') return;
      await PushNotifications.register();
    } catch (err) {
      console.warn('Push setup failed', err);
    }
  }

  /** Call before logging out so this phone stops getting the person's pushes. */
  async stop(): Promise<void> {
    if (!this.supported) return;
    const { value: token } = await Preferences.get({ key: TOKEN_KEY });
    if (token) {
      await firstValueFrom(this.api.post('/push/devices/remove', { token })).catch(() => undefined);
      await Preferences.remove({ key: TOKEN_KEY });
    }
    await PushNotifications.removeAllDeliveredNotifications().catch(() => undefined);
  }

  private listen(): void {
    if (this.listening) return;
    this.listening = true;

    void PushNotifications.addListener('registration', ({ value: token }) => {
      void this.sendToken(token);
    });

    void PushNotifications.addListener('registrationError', (err) => console.warn('Push registration failed', err));

    // Arrived while the app is open: show it in-app and bump the bell.
    void PushNotifications.addListener('pushNotificationReceived', (n) => {
      this.zone.run(() => {
        void this.notifications.refreshUnread();
        void this.showToast(n);
      });
    });

    void PushNotifications.addListener('pushNotificationActionPerformed', ({ notification }) => {
      this.zone.run(() => void this.open(notification.data as Record<string, string> | undefined));
    });
  }

  private async sendToken(token: string): Promise<void> {
    try {
      await firstValueFrom(
        this.api.post('/push/devices', {
          platform: Capacitor.getPlatform() === 'ios' ? 'ios' : 'android',
          token,
          appVersion: this.version.snapshot.displayFull,
        }),
      );
      await Preferences.set({ key: TOKEN_KEY, value: token });
    } catch (err) {
      console.warn('Push token not saved', err);
    }
  }

  private async showToast(n: PushNotificationSchema): Promise<void> {
    const t = await this.toasts.create({
      header: n.title,
      message: n.body,
      duration: 4000,
      position: 'top',
      buttons: [{ text: 'Open', handler: () => void this.open(n.data as Record<string, string> | undefined) }],
    });
    await t.present();
  }

  /** Same targets the web bell links to, mapped to the app's screens. */
  private async open(data: Record<string, string> | undefined): Promise<void> {
    void this.notifications.refreshUnread();
    const d = data ?? {};
    const route = d['route'] ?? '';
    const taskFromRoute = /tasks\/projects\/[^/]+\/tasks\/([^/?]+)/.exec(route)?.[1];
    const taskId = d['taskId'] || taskFromRoute;
    if (taskId) {
      await this.router.navigate(['/tasks', taskId]);
    } else if (d['invoiceId']) {
      await this.router.navigate(['/invoices', d['invoiceId']]);
    } else if (d['projectId']) {
      await this.router.navigate(['/projects', d['projectId']]);
    } else if (d['clientId']) {
      await this.router.navigate(['/accounts', d['clientId']]);
    } else {
      await this.overlays.openNotifications();
    }
  }
}

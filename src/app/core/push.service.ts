import { Injectable, NgZone, inject } from '@angular/core';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { Capacitor } from '@capacitor/core';
import { Preferences } from '@capacitor/preferences';
import { PushNotifications } from '@capacitor/push-notifications';
import { ApiService } from './api.service';
import { NotificationsService } from './notifications.service';
import { MessagesService } from './messages.service';
import { OverlaysService } from './overlays.service';
import { AppVersionService } from './app-version.service';
import { WEB_APP_URL } from './record-links';

const TOKEN_KEY = 'manila.push.token';
/** Must match the API's FCM channel_id and the manifest's default_notification_channel_id. */
const ANDROID_CHANNEL_ID = 'manila';
const SENT_AT_KEY = 'manila.push.sentAt';
/** Re-confirm a known token with the server about once a week, in case the server lost it. */
const RESEND_AFTER_MS = 7 * 24 * 3600 * 1000;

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
  private readonly notifications = inject(NotificationsService);
  private readonly messages = inject(MessagesService);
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
      if (Capacitor.getPlatform() === 'android') {
        // Android 8+: pushes land in a channel; the server sends channel_id "manila" (high importance = heads-up banner).
        await PushNotifications.createChannel({
          id: ANDROID_CHANNEL_ID,
          name: 'Manila',
          description: 'Messages, bookings, tasks and other Manila notifications',
          importance: 4,
          visibility: 0,
        }).catch(() => undefined);
      }
      await PushNotifications.register();
    } catch (err) {
      console.warn('Push setup failed', err);
    }
  }

  /** Device token registered and OS permission granted (for More → Push notifications). */
  async isEnabled(): Promise<boolean> {
    if (!this.supported) return false;
    const perm = await PushNotifications.checkPermissions();
    if (perm.receive !== 'granted') return false;
    const { value: token } = await Preferences.get({ key: TOKEN_KEY });
    return !!token;
  }

  /** Turn pushes on (permission + register) or off (remove device token). */
  async setEnabled(on: boolean): Promise<boolean> {
    if (!this.supported) return false;
    if (on) {
      await this.start();
      return (await PushNotifications.checkPermissions()).receive === 'granted';
    }
    await this.stop();
    return true;
  }

  /** True once this phone's token is on the server (recently). */
  async isRegistered(): Promise<boolean> {
    if (!this.supported) return true;
    const [{ value: token }, { value: sentAt }] = await Promise.all([
      Preferences.get({ key: TOKEN_KEY }),
      Preferences.get({ key: SENT_AT_KEY }),
    ]);
    return !!token && !!sentAt && Date.now() - Number(sentAt) < RESEND_AFTER_MS;
  }

  /** Call before logging out so this phone stops getting the person's pushes. */
  async stop(): Promise<void> {
    if (!this.supported) return;
    const { value: token } = await Preferences.get({ key: TOKEN_KEY });
    if (token) {
      await firstValueFrom(this.api.post('/push/devices/remove', { token })).catch(() => undefined);
      await Preferences.remove({ key: TOKEN_KEY });
      await Preferences.remove({ key: SENT_AT_KEY });
    }
    await PushNotifications.removeAllDeliveredNotifications().catch(() => undefined);
    await this.notifications.clearForSignOut();
  }

  private listen(): void {
    if (this.listening) return;
    this.listening = true;

    void PushNotifications.addListener('registration', ({ value: token }) => {
      void this.sendToken(token);
    });

    void PushNotifications.addListener('registrationError', (err) => console.warn('Push registration failed', err));

    // Arrived while the app is open: iOS/Android already show their own banner
    // (presentationOptions in capacitor.config.ts), so just bump the bell and Messages counts.
    void PushNotifications.addListener('pushNotificationReceived', () => {
      this.zone.run(() => {
        void this.notifications.refreshUnread();
        void this.messages.refreshUnread();
      });
    });

    void PushNotifications.addListener('pushNotificationActionPerformed', ({ notification }) => {
      this.zone.run(() => void this.open(notification.data as Record<string, string> | undefined));
    });
  }

  private async sendToken(token: string): Promise<void> {
    // iOS hands back the same token on every launch; only tell the server when it's new or stale.
    const { value: saved } = await Preferences.get({ key: TOKEN_KEY });
    if (saved === token && (await this.isRegistered())) return;
    try {
      await firstValueFrom(
        this.api.post('/push/devices', {
          platform: Capacitor.getPlatform() === 'ios' ? 'ios' : 'android',
          token,
          appVersion: this.version.snapshot.displayFull,
        }),
      );
      await Preferences.set({ key: TOKEN_KEY, value: token });
      await Preferences.set({ key: SENT_AT_KEY, value: String(Date.now()) });
    } catch (err) {
      console.warn('Push token not saved', err);
    }
  }

  /** Same targets the web bell links to, mapped to the app's screens; anything web-only opens the bell. */
  private async open(data: Record<string, string> | undefined): Promise<void> {
    void this.notifications.refreshUnread();
    void this.messages.refreshUnread();
    const target = pushTarget(data ?? {});
    if (target) await this.router.navigate(target);
    else await this.overlays.openNotifications();
  }
}

/** App route for a push's data, or null when that record only has a screen on the web. */
export function pushTarget(d: Record<string, string>): string[] | null {
  const route = d['route'] ?? '';
  const type = d['entityType'];
  const id = d['entityId'];
  const taskId = d['taskId'] || (type === 'task' ? id : undefined) || /tasks\/projects\/[^/]+\/tasks\/([^/?]+)/.exec(route)?.[1];
  if (taskId) return ['/tabs/tasks', taskId];
  const invoiceId = d['invoiceId'] || (type === 'invoice' ? id : undefined) || /^invoices\/([^/?]+)/.exec(route)?.[1];
  if (invoiceId) return ['/tabs/invoices', invoiceId];
  // Messages: a direct message, a service's thread or a property topic opens that conversation.
  const conversationId =
    d['conversationId'] || d['topicId'] || (type === 'conversation' ? id : undefined) || /^messages\/([^/?]+)/.exec(route)?.[1];
  if (conversationId) return ['/tabs/messages', conversationId];
  // Older property-message notifications with no topic: the property's messages.
  if (type === 'property_message' && d['propertyId']) return ['/tabs/visits/properties', d['propertyId'], 'messages'];
  // Visit notifications also carry the clientId: check visits before accounts so they open the visit.
  const visitId = d['visitId'] || (type === 'visit' ? id : undefined) || /^visits\/([^/?]+)/.exec(route)?.[1];
  // A service's checklist (visits/:id/forms/:formId) opens on that checklist.
  const visitFormId = /^visits\/[^/?]+\/forms\/([^/?]+)/.exec(route)?.[1];
  if (visitId) return visitFormId ? ['/tabs/visits', visitId, 'forms', visitFormId] : ['/tabs/visits', visitId];
  if (type === 'stay' && d['clientId']) return ['/tabs/visits/properties', d['clientId']];
  const clientId = d['clientId'] || (type === 'client' ? id : undefined) || /^(?:clients|accounts)\/([^/?]+)/.exec(route)?.[1];
  if (clientId) return ['/tabs/accounts', clientId];
  const projectId =
    (type === 'project' ? id : undefined) || /(?:^|\/)projects\/([^/?]+)/.exec(route)?.[1] || d['projectId'];
  if (projectId) return ['/tabs/projects', projectId];
  return null;
}

/**
 * Where tapping an in-app notification goes: the record's screen in the app when there is one
 * (task, invoice, visit, account, project), else its page in Manila on the web (form results and the like),
 * else nowhere. Uses the notification's meta (entityType, entityId, route), same as the web bell.
 */
export function notificationTarget(meta: Record<string, unknown> | null): { app: string[] } | { web: string } | null {
  if (!meta) return null;
  const route = Array.isArray(meta['route']) ? (meta['route'] as string[]).join('/') : String(meta['route'] ?? '');
  const flat: Record<string, string> = { route };
  for (const [k, v] of Object.entries(meta)) if (typeof v === 'string' && k !== 'route') flat[k] = v;
  const app = pushTarget(flat);
  if (app) return { app };
  if (route) return { web: `${WEB_APP_URL}/${route.replace(/^\//, '')}` };
  return null;
}

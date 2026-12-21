import { Injectable, NgZone, inject } from '@angular/core';
import { Router } from '@angular/router';
import { Capacitor } from '@capacitor/core';
import { App } from '@capacitor/app';
import { Browser } from '@capacitor/browser';
import { AuthService } from './auth.service';
import { pushTarget } from './push.service';
import { WEB_APP_URL } from './record-links';

const WEB_APP_HOST = new URL(WEB_APP_URL).host;
/** The app's own URL scheme (Info.plist and the Android intent filter); Google sign-in returns on it too. */
const APP_SCHEME = 'com.yourmanila.app';

/**
 * App route for a link to Manila on the web (the buttons in Manila emails), or null when that page has no
 * screen in the app. Keep in step with the paths listed in the web app's .well-known/apple-app-site-association
 * and the Android intent filter: only those paths open the app at all.
 */
export function deepLinkTarget(url: string): string[] | null {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'https:' || parsed.host !== WEB_APP_HOST) return null;
  const path = parsed.pathname.replace(/^\/+|\/+$/g, '');
  // Sign-in emails link to the bare address.
  if (!path) return ['/'];
  // An older property topic link: the topic is a conversation in Messages now.
  const property = /^properties\/([^/]+)\/messages(?:\/([^/]+))?$/.exec(path);
  if (property) {
    return property[2] ? ['/tabs/messages', property[2]] : ['/tabs/visits/properties', property[1], 'messages'];
  }
  // An organization on the web is an account in the app.
  const organization = /^organizations\/([^/]+)/.exec(path);
  if (organization) return ['/tabs/accounts', organization[1]];
  // Tasks, projects, invoices, visits, clients: same mapping as a tapped push.
  return pushTarget({ route: path });
}

/**
 * The invite token from the invite email's link (https://hq.yourmanila.app/accept-invite?token=…) or from the web
 * accept page's "Open the Manila app" (com.yourmanila.app://accept-invite?token=…), else null.
 */
export function inviteToken(url: string): string | null {
  try {
    const parsed = new URL(url);
    const web = parsed.protocol === 'https:' && parsed.host === WEB_APP_HOST && parsed.pathname.replace(/\/+$/, '') === '/accept-invite';
    const app = parsed.protocol === `${APP_SCHEME}:` && parsed.host === 'accept-invite';
    if (!web && !app) return null;
    return parsed.searchParams.get('token') || null;
  } catch {
    return null;
  }
}

/**
 * Opens the right screen when a Manila link (https://hq.yourmanila.app/...) opens the app: iOS Universal Links
 * and Android App Links, both while running and from a cold start. Signed out, the person logs in first and
 * the link opens after (see LoginPage). A link with no screen in the app opens in the browser.
 */
@Injectable({ providedIn: 'root' })
export class DeepLinkService {
  private readonly router = inject(Router);
  private readonly zone = inject(NgZone);
  private readonly auth = inject(AuthService);
  private started = false;
  private pending: string[] | null = null;
  private lastUrl: string | null = null;
  private lastAt = 0;

  /** Call once at launch. */
  async start(): Promise<void> {
    if (this.started || !Capacitor.isNativePlatform()) return;
    this.started = true;
    void App.addListener('appUrlOpen', ({ url }) => this.zone.run(() => void this.open(url)));
    const launch = await App.getLaunchUrl().catch(() => undefined);
    if (launch?.url) await this.zone.run(() => this.open(launch.url));
  }

  /** After signing in: open the link that was waiting for the login, if any. */
  async openPending(): Promise<void> {
    const target = this.pending;
    this.pending = null;
    if (target) await this.router.navigate(target);
  }

  private async open(url: string): Promise<void> {
    // A cold start can report the same link twice (launch URL and appUrlOpen).
    const now = Date.now();
    if (url === this.lastUrl && now - this.lastAt < 3000) return;
    this.lastUrl = url;
    this.lastAt = now;

    // An invite opens the set-password screen, signed in or not (it may be for another account).
    const token = inviteToken(url);
    if (token) {
      await this.router.navigate(['/accept-invite'], { queryParams: { token } });
      return;
    }

    // Google sign-in's callback and the bare "Open the Manila app" (com.yourmanila.app://) need nothing here;
    // anything not on the web app is not ours.
    if (!url.startsWith('https://')) return;
    try {
      if (new URL(url).host !== WEB_APP_HOST) return;
    } catch {
      return;
    }

    const target = deepLinkTarget(url);
    if (!target) {
      await Browser.open({ url }).catch(() => undefined);
      return;
    }
    await this.auth.ready();
    if (!this.auth.isAuthenticated()) {
      this.pending = target;
      await this.router.navigateByUrl('/login');
      return;
    }
    await this.router.navigate(target);
  }
}

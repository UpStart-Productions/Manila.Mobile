import { Component, OnInit } from '@angular/core';
import { IonApp, IonRouterOutlet, Platform } from '@ionic/angular/standalone';
import { Capacitor } from '@capacitor/core';
import { SplashScreen } from '@capacitor/splash-screen';
import { App } from '@capacitor/app';
import { Keyboard } from '@capacitor/keyboard';
import { startKeyboardLayout } from './core/keyboard-layout';
import { StatusBar, Style } from '@capacitor/status-bar';
import { CapacitorUpdater } from '@capgo/capacitor-updater';
import { AuthService } from './core/auth.service';
import { PushService } from './core/push.service';
import { NotificationsService } from './core/notifications.service';
import { DeepLinkService } from './core/deep-links';
import { effect, inject } from '@angular/core';
import { QuickAddTaskComponent } from './shared/quick-add/quick-add-task.component';
import { AppLockService } from './core/app-lock.service';
import { AppLockComponent } from './shared/app-lock.component';
import { NavHistoryService } from './core/nav-history.service';

@Component({
  selector: 'app-root',
  templateUrl: 'app.component.html',
  imports: [IonApp, IonRouterOutlet, QuickAddTaskComponent, AppLockComponent],
})
export class AppComponent implements OnInit {
  private readonly push = inject(PushService);
  private readonly notifications = inject(NotificationsService);
  private readonly deepLinks = inject(DeepLinkService);
  readonly appLock = inject(AppLockService);
  /** Created at launch so it sees every screen from the first one (Back follows that trail). */
  private readonly navHistory = inject(NavHistoryService);
  private readonly platform = inject(Platform);

  constructor(private readonly authService: AuthService) {
    // Android's back button follows the same trail as the on-screen back arrow. Sheets and menus (higher priority)
    // still close first; with nothing to go back to, Ionic's default runs (leave the app).
    this.platform.backButton.subscribeWithPriority(10, (processNextHandler) => {
      if (this.navHistory.canGoBack()) void this.navHistory.back('/tabs/home');
      else processNextHandler();
    });
    // Whenever someone is signed in (launch or fresh login), make sure the phone is set up for push.
    effect(() => {
      if (this.authService.state() === 'authenticated') {
        void this.push.start();
        void this.notifications.refreshUnread();
      }
    });
    // Only if the server doesn't have this phone yet (an earlier try failed, e.g. offline):
    // try again when the app comes back to the front instead of waiting for a relaunch.
    void App.addListener('resume', async () => {
      if (this.authService.state() !== 'authenticated') return;
      // Things may have been read on the web while the app was away: re-sync the bell (and so the icon).
      void this.notifications.refreshUnread();
      if (!(await this.push.isRegistered())) void this.push.start();
    });
  }

  async ngOnInit(): Promise<void> {
    if (!Capacitor.isNativePlatform()) return;
    startKeyboardLayout();
    // Links to hq.yourmanila.app (Manila emails) open their screen in the app.
    void this.deepLinks.start();
    // Tell the OTA updater this bundle booted. Without it, a new bundle is rolled back
    // after appReadyTimeout on the assumption that it crashed.
    void CapacitorUpdater.notifyAppReady().catch((err) => console.warn('notifyAppReady failed', err));
    void StatusBar.setStyle({ style: Style.Light }).catch(() => undefined);
    // Belt and braces with ios.scrollEnabled=false: if iOS panned the page to show a focused input,
    // put it back when the keyboard goes away, so bottom bars and taps line up again.
    void Keyboard.addListener('keyboardDidHide', () => {
      if (window.scrollY || document.documentElement.scrollTop) window.scrollTo(0, 0);
    });
    // The native splash stays up (launchAutoHide: false) until we know whether
    // to show the login screen or the app, so neither flashes on launch.
    // Never leave the splash up for long, even if the session check stalls (no network on launch).
    // With the app lock on, the lock screen goes up under the splash, so the app never shows before Face ID.
    const launch = Promise.all([this.authService.ready(), this.appLock.ready()]).then(() => this.appLock.lockQuietly());
    await Promise.race([launch, new Promise((r) => setTimeout(r, 4000))]);
    // Give the first route a frame to paint before fading the splash, then ask for Face ID if locked.
    requestAnimationFrame(() => {
      void SplashScreen.hide({ fadeOutDuration: 300 })
        .catch(() => undefined)
        .then(() => launch)
        .then(() => this.appLock.unlock());
    });
  }
}

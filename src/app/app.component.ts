import { Component, OnInit } from '@angular/core';
import { IonApp, IonRouterOutlet } from '@ionic/angular/standalone';
import { Capacitor } from '@capacitor/core';
import { SplashScreen } from '@capacitor/splash-screen';
import { App } from '@capacitor/app';
import { Keyboard } from '@capacitor/keyboard';
import { startKeyboardLayout } from './core/keyboard-layout';
import { StatusBar, Style } from '@capacitor/status-bar';
import { CapacitorUpdater } from '@capgo/capacitor-updater';
import { AuthService } from './core/auth.service';
import { PushService } from './core/push.service';
import { effect, inject } from '@angular/core';
import { QuickAddTaskComponent } from './shared/quick-add/quick-add-task.component';

@Component({
  selector: 'app-root',
  templateUrl: 'app.component.html',
  imports: [IonApp, IonRouterOutlet, QuickAddTaskComponent],
})
export class AppComponent implements OnInit {
  private readonly push = inject(PushService);

  constructor(private readonly authService: AuthService) {
    // Whenever someone is signed in (launch or fresh login), make sure the phone is set up for push.
    effect(() => {
      if (this.authService.state() === 'authenticated') void this.push.start();
    });
    // Only if the server doesn't have this phone yet (an earlier try failed, e.g. offline):
    // try again when the app comes back to the front instead of waiting for a relaunch.
    void App.addListener('resume', async () => {
      if (this.authService.state() === 'authenticated' && !(await this.push.isRegistered())) void this.push.start();
    });
  }

  async ngOnInit(): Promise<void> {
    if (!Capacitor.isNativePlatform()) return;
    startKeyboardLayout();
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
    await Promise.race([this.authService.ready(), new Promise((r) => setTimeout(r, 4000))]);
    // Give the first route a frame to paint before fading the splash.
    requestAnimationFrame(() => void SplashScreen.hide({ fadeOutDuration: 300 }).catch(() => undefined));
  }
}

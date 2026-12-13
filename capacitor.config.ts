import type { CapacitorConfig } from '@capacitor/cli';
import { KeyboardResize } from '@capacitor/keyboard';

// Separate bundle ID from the UpStart Back Office app (com.upstartbackoffice.app)
// so both can be installed side by side on the same device.
const config: CapacitorConfig = {
  appId: 'com.yourmanila.app',
  appName: 'Manila',
  webDir: 'www',
  backgroundColor: '#ffffff',
  ios: {
    backgroundColor: '#ffffff',
    // Ionic scrolls inside ion-content, so the web view itself never needs to. With this off, the
    // Keyboard plugin pins the web view's scroll offset at zero; otherwise iOS can pan the whole page
    // up to reveal a focused input and leave it there (bottom bars ~100px high, taps landing off).
    scrollEnabled: false,
  },
  android: {
    backgroundColor: '#ffffff',
  },
  plugins: {
    CapacitorHttp: {
      enabled: true,
    },
    PushNotifications: {
      // Show banners, sounds and the badge even when the app is open.
      presentationOptions: ['badge', 'sound', 'alert'],
    },
    LocalNotifications: {
      // Reminders scheduled on the phone. No 'badge': the icon number only ever mirrors the bell
      // (NotificationsService), so a local reminder must never change it.
      presentationOptions: ['sound', 'banner', 'list'],
      smallIcon: 'ic_stat_manila',
      iconColor: '#1B6FA0',
    },
    CapacitorUpdater: {
      // Download a new web bundle when the app opens; switch to it when the app is next
      // backgrounded, never mid-use (applying on open caused white flashes in LoveINC).
      autoUpdate: 'atBackground',
      updateUrl: 'https://api.yourmanila.app/api/public-ota/update-check',
      // Native config baked in at `cap sync`; changing it needs a sync and a new native build.
      appReadyTimeout: 10000,
      // Off by default the plugin reports usage and JS errors to Capgo's cloud; we don't use Capgo.
      statsUrl: '',
      channelUrl: '',
    },
    SplashScreen: {
      // Hidden from AppComponent once the session check finishes, so the
      // app never flashes the login screen for a signed-in user.
      launchAutoHide: false,
      launchShowDuration: 3000,
      launchFadeOutDuration: 300,
      backgroundColor: '#ffffff',
      androidSplashResourceName: 'splash',
      androidScaleType: 'CENTER_CROP',
      showSpinner: false,
      splashFullScreen: true,
      splashImmersive: true,
    },
    Keyboard: {
      // We move the app with the keyboard ourselves (src/app/core/keyboard-layout.ts); the plugin's
      // own resize lands half a second late. No resizeOnFullScreen: on Android, Capacitor's SystemBars
      // already shrinks the web view above the keyboard and warns if this is set.
      resize: KeyboardResize.None,
    },
  },
};

export default config;

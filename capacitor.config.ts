import type { CapacitorConfig } from '@capacitor/cli';

// Separate bundle ID from the UpStart Back Office app (com.upstartbackoffice.app)
// so both can be installed side by side on the same device.
const config: CapacitorConfig = {
  appId: 'com.yourmanila.app',
  appName: 'Manila',
  webDir: 'www',
  backgroundColor: '#ffffff',
  ios: {
    backgroundColor: '#ffffff',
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
      resizeOnFullScreen: true,
    },
  },
};

export default config;

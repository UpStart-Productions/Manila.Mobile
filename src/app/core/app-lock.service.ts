import { Injectable, effect, inject, signal } from '@angular/core';
import { AlertController } from '@ionic/angular/standalone';
import { Capacitor } from '@capacitor/core';
import { App } from '@capacitor/app';
import { Preferences } from '@capacitor/preferences';
import { BiometricOptions, BiometryType, NativeBiometric } from '@capgo/capacitor-native-biometric';
import { AuthService } from './auth.service';

/** Per phone, not per account: it's about who is holding this device. Cleared whenever the person is signed out. */
const PREF_KEY = 'manila.appLock.enabled';

/** Asked once per person per phone, right after they sign in: "Use Face ID to unlock Manila?". */
const OFFERED_KEY = 'manila.appLock.offered';

/** Away this long (app in the background) and Manila asks again. Short trips (camera, Google sign-in, a text) don't. */
export const LOCK_AFTER_MS = 5 * 60 * 1000;

/**
 * Optional app lock: Face ID / Touch ID / fingerprint to get back into Manila.
 *
 * It never signs anyone out and never touches the Cognito session (Manila only logs out on an explicit
 * Log out). It only covers the app with the lock screen until the person proves it's them. The device
 * passcode is always offered as the fallback, so nobody is ever stuck outside.
 */
@Injectable({ providedIn: 'root' })
export class AppLockService {
  private readonly auth = inject(AuthService);
  private readonly alerts = inject(AlertController);

  /** The person turned the lock on, on this phone. */
  readonly enabled = signal(false);
  /** The lock screen is up. */
  readonly locked = signal(false);
  /** "Face ID", "Touch ID", "Fingerprint"…, or null when this phone can't do biometrics. */
  readonly biometryLabel = signal<string | null>(null);

  private readonly readyPromise: Promise<void>;
  private backgroundedAt: number | null = null;
  private prompting = false;

  constructor() {
    this.readyPromise = this.load();

    // Signed out (Log out, or a session Cognito rejected): drop the lock so the next person starts fresh.
    // Signed in from the login screen (not a saved session at launch): offer the lock once.
    let previous = this.auth.state();
    effect(() => {
      const state = this.auth.state();
      if (state === 'unauthenticated') {
        this.locked.set(false);
        if (this.enabled()) void this.setEnabled(false);
      }
      if (previous === 'unauthenticated' && state === 'authenticated') void this.offerAfterSignIn();
      previous = state;
    });

    if (Capacitor.isNativePlatform()) {
      void App.addListener('pause', () => {
        this.backgroundedAt = Date.now();
      });
      void App.addListener('resume', () => {
        const away = this.backgroundedAt == null ? 0 : Date.now() - this.backgroundedAt;
        this.backgroundedAt = null;
        if (away >= LOCK_AFTER_MS) this.lock();
      });
    }
  }

  /** Resolves once the saved setting and the phone's biometry type are known. */
  ready(): Promise<void> {
    return this.readyPromise;
  }

  /** Cover the app and ask right away, if the lock is on and someone is signed in. */
  lock(): void {
    if (!this.enabled() || this.auth.state() !== 'authenticated') return;
    this.locked.set(true);
    void this.unlock();
  }

  /** Show the lock screen without asking yet (launch: the prompt waits until the splash has gone). */
  lockQuietly(): void {
    if (this.enabled() && this.auth.state() === 'authenticated') this.locked.set(true);
  }

  /** Ask for Face ID (or the passcode). True once the person is in. */
  async unlock(): Promise<boolean> {
    if (!this.locked()) return true;
    if (this.prompting) return false;
    this.prompting = true;
    try {
      await NativeBiometric.verifyIdentity(promptOptions('Unlock Manila', 'Unlock Manila'));
      this.locked.set(false);
      return true;
    } catch {
      return false; // cancelled or failed: the lock screen stays, with its Unlock button
    } finally {
      this.prompting = false;
    }
  }

  /** Turn the lock on: only after one successful check, so nobody switches it on and then can't get back in. */
  async enable(): Promise<boolean> {
    if (!this.biometryLabel()) return false;
    try {
      await NativeBiometric.verifyIdentity(
        promptOptions(`Use ${this.biometryLabel()} to unlock Manila`, `Turn on ${this.biometryLabel()}`),
      );
    } catch {
      return false;
    }
    await this.setEnabled(true);
    return true;
  }

  /** "Use Face ID to unlock Manila?" after a sign-in, once per person on this phone. Skipped without Face ID or a fingerprint set up. */
  private async offerAfterSignIn(): Promise<void> {
    await this.ready();
    const label = this.biometryLabel();
    if (!label || label === 'Passcode' || label === 'PIN' || this.enabled()) return;
    // Let the home screen land first.
    await new Promise((r) => setTimeout(r, 800));
    const userId = this.auth.currentUser()?.id;
    if (!userId || this.auth.state() !== 'authenticated') return;
    const key = `${OFFERED_KEY}.${userId}`;
    if ((await Preferences.get({ key })).value) return;
    await Preferences.set({ key, value: '1' });
    const alert = await this.alerts.create({
      header: `Use ${label} to unlock Manila?`,
      message: 'You can change this anytime under More.',
      buttons: [
        { text: 'Not now', role: 'cancel' },
        { text: 'Turn on', handler: () => void this.enable() },
      ],
    });
    await alert.present();
  }

  async disable(): Promise<void> {
    await this.setEnabled(false);
  }

  private async setEnabled(on: boolean): Promise<void> {
    this.enabled.set(on);
    if (on) await Preferences.set({ key: PREF_KEY, value: '1' });
    else await Preferences.remove({ key: PREF_KEY });
  }

  private async load(): Promise<void> {
    if (!Capacitor.isNativePlatform()) return;
    try {
      const result = await NativeBiometric.isAvailable({ useFallback: true });
      this.biometryLabel.set(result.isAvailable ? labelFor(result.biometryType) : null);
    } catch {
      this.biometryLabel.set(null);
    }
    const { value } = await Preferences.get({ key: PREF_KEY });
    // If biometrics were removed from the phone since, the passcode fallback still unlocks.
    this.enabled.set(value === '1');
  }
}

/**
 * The phone's passcode is always the way back in. iOS takes useFallback; Android ignores it and instead needs
 * DEVICE_CREDENTIAL among the allowed types (which drops the prompt's Cancel button; the lock screen has Log out).
 */
function promptOptions(reason: string, title: string): BiometricOptions {
  return {
    reason,
    title,
    useFallback: true,
    maxAttempts: 5,
    allowedBiometryTypes: [
      BiometryType.FINGERPRINT,
      BiometryType.FACE_AUTHENTICATION,
      BiometryType.IRIS_AUTHENTICATION,
      BiometryType.DEVICE_CREDENTIAL,
    ],
  };
}

function labelFor(type: BiometryType): string {
  switch (type) {
    case BiometryType.FACE_ID:
      return 'Face ID';
    case BiometryType.TOUCH_ID:
      return 'Touch ID';
    case BiometryType.FINGERPRINT:
      return 'Fingerprint';
    case BiometryType.FACE_AUTHENTICATION:
      return 'Face unlock';
    case BiometryType.DEVICE_CREDENTIAL:
      return Capacitor.getPlatform() === 'ios' ? 'Passcode' : 'PIN';
    default:
      return Capacitor.getPlatform() === 'ios' ? 'Passcode' : 'Biometrics';
  }
}

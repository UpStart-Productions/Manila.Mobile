import { Injectable, effect, inject, signal } from '@angular/core';
import { AlertController } from '@ionic/angular/standalone';
import { Capacitor } from '@capacitor/core';
import { App } from '@capacitor/app';
import { Preferences } from '@capacitor/preferences';
import { BiometricOptions, BiometryType, NativeBiometric } from '@capgo/capacitor-native-biometric';
import { AuthService } from './auth.service';

/** Per phone, not per account: it's about who is holding this device. Cleared whenever the person is signed out. */
const PREF_KEY = 'manila.appLock.enabled';

/** Asked once per person per phone after they sign in: "Use Face ID to unlock Manila?". */
const OFFERED_KEY = 'manila.appLock.offered';

const LAST_UNLOCK_KEY = 'manila.appLock.lastUnlockAt';

/** Away this long (app in the background) before we may ask again, after the daily grace has expired. */
export const LOCK_AFTER_MS = 5 * 60 * 1000;

/** After a successful unlock, do not ask again until this long has passed (even on cold start). */
export const UNLOCK_GRACE_MS = 24 * 60 * 60 * 1000;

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
    // Signed in (fresh login or restored session): offer the lock once per user on this phone.
    let previous = this.auth.state();
    effect(() => {
      const state = this.auth.state();
      if (state === 'unauthenticated') {
        this.locked.set(false);
        if (this.enabled()) void this.setEnabled(false);
        void Preferences.remove({ key: LAST_UNLOCK_KEY });
      }
      if (state === 'authenticated' && previous !== 'authenticated') void this.offerAfterSignIn();
      previous = state;
    });

    if (Capacitor.isNativePlatform()) {
      void App.addListener('pause', () => {
        this.backgroundedAt = Date.now();
      });
      void App.addListener('resume', () => {
        const away = this.backgroundedAt == null ? 0 : Date.now() - this.backgroundedAt;
        this.backgroundedAt = null;
        if (away >= LOCK_AFTER_MS) void this.lock();
      });
    }
  }

  /** Resolves once the saved setting and the phone's biometry type are known. */
  ready(): Promise<void> {
    return this.readyPromise;
  }

  /** Cover the app and ask right away, if the lock is on and the daily grace has expired. */
  lock(): void {
    void this.applyLockIfNeeded(true);
  }

  /** Show the lock screen without asking yet (launch: the prompt waits until the splash has gone). */
  lockQuietly(): void {
    void this.applyLockIfNeeded(false);
  }

  /** Ask for Face ID (or the passcode). True once the person is in. */
  async unlock(): Promise<boolean> {
    if (!this.locked()) return true;
    if (this.prompting) return false;
    this.prompting = true;
    try {
      await NativeBiometric.verifyIdentity(promptOptions('Unlock Manila', 'Unlock Manila'));
      this.locked.set(false);
      await this.recordUnlock();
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
    await this.recordUnlock();
    return true;
  }

  /** "Use Face ID to unlock Manila?" once per person on this phone. Skipped when biometrics aren't available. */
  private async offerAfterSignIn(): Promise<void> {
    await this.ready();
    const label = this.biometryLabel();
    if (!label || label === 'Passcode' || label === 'PIN' || this.enabled()) return;
    await new Promise((r) => setTimeout(r, 800));
    let userId = this.auth.currentUser()?.id;
    for (let i = 0; !userId && i < 25 && this.auth.state() === 'authenticated'; i++) {
      await new Promise((r) => setTimeout(r, 100));
      userId = this.auth.currentUser()?.id;
    }
    if (!userId || this.auth.state() !== 'authenticated') return;
    const key = `${OFFERED_KEY}.${userId}`;
    if ((await Preferences.get({ key })).value) return;

    const markOffered = () => void Preferences.set({ key, value: '1' });

    const alert = await this.alerts.create({
      header: `Use ${label} to unlock Manila?`,
      message: 'Ask again at most once a day after you have been away. You can change this anytime under More.',
      buttons: [
        { text: 'Not now', role: 'cancel', handler: () => markOffered() },
        {
          text: 'Turn on',
          handler: () => {
            void this.enable();
            markOffered();
          },
        },
      ],
    });
    await alert.present();
  }

  async disable(): Promise<void> {
    await this.setEnabled(false);
    await Preferences.remove({ key: LAST_UNLOCK_KEY });
  }

  private async applyLockIfNeeded(promptNow: boolean): Promise<void> {
    if (!(await this.shouldLock())) return;
    this.locked.set(true);
    if (promptNow) void this.unlock();
  }

  /** Lock is on, someone is signed in, and the last successful unlock was more than UNLOCK_GRACE_MS ago. */
  private async shouldLock(): Promise<boolean> {
    if (!this.enabled() || this.auth.state() !== 'authenticated') return false;
    const { value } = await Preferences.get({ key: LAST_UNLOCK_KEY });
    if (!value) return true;
    const at = Number(value);
    if (!Number.isFinite(at)) return true;
    return Date.now() - at >= UNLOCK_GRACE_MS;
  }

  private async recordUnlock(): Promise<void> {
    await Preferences.set({ key: LAST_UNLOCK_KEY, value: String(Date.now()) });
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
import type { KeyValueStorageInterface } from '@aws-amplify/core';
import { Capacitor } from '@capacitor/core';
import { Preferences } from '@capacitor/preferences';

/**
 * Where Amplify keeps the Cognito tokens on the phone.
 *
 * Amplify's default is the web view's localStorage. WebKit writes localStorage to disk lazily,
 * so when iOS (or Xcode's Stop button) kills the app soon after login, the tokens are lost and
 * the person has to log in again on the next launch. Capacitor Preferences writes to
 * UserDefaults / SharedPreferences natively, which survives that. In the browser we keep
 * localStorage.
 *
 * Tokens saved by an older build in localStorage are copied over on first read.
 */
export class NativeTokenStorage implements KeyValueStorageInterface {
  async setItem(key: string, value: string): Promise<void> {
    await Preferences.set({ key, value });
  }

  async getItem(key: string): Promise<string | null> {
    const { value } = await Preferences.get({ key });
    if (value != null) return value;
    const legacy = localStorage.getItem(key);
    if (legacy != null) {
      await Preferences.set({ key, value: legacy });
      localStorage.removeItem(key);
    }
    return legacy;
  }

  async removeItem(key: string): Promise<void> {
    await Preferences.remove({ key });
    localStorage.removeItem(key);
  }

  async clear(): Promise<void> {
    const { keys } = await Preferences.keys();
    await Promise.all(
      keys.filter((k) => k.startsWith('CognitoIdentityServiceProvider.')).map((key) => Preferences.remove({ key })),
    );
  }
}

export function useNativeTokenStorage(setStorage: (s: KeyValueStorageInterface) => void): void {
  if (Capacitor.isNativePlatform()) setStorage(new NativeTokenStorage());
}

/** Reads a value from wherever Amplify keeps the tokens (Preferences on the phone, localStorage in the browser), without any network call. */
export async function readTokenStorage(key: string): Promise<string | null> {
  if (Capacitor.isNativePlatform()) {
    const { value } = await Preferences.get({ key });
    if (value != null) return value;
  }
  return localStorage.getItem(key);
}

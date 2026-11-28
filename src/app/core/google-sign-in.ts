import { App } from '@capacitor/app';
import { Browser } from '@capacitor/browser';
import type { PluginListenerHandle } from '@capacitor/core';
import { environment } from '../../environments/environment';

/**
 * Google sign-in through the Cognito hosted login (auth.yourmanila.app), done by hand with
 * OAuth code + PKCE because Google refuses sign-in inside an app's own web view:
 *
 *  1. open the hosted login in the system browser sheet (SFSafariViewController / Custom Tabs)
 *     straight to Google (identity_provider=Google);
 *  2. Cognito redirects to com.yourmanila.app://auth/callback, which iOS and Android hand back
 *     to the app (URL scheme in Info.plist / AndroidManifest.xml);
 *  3. trade the code for tokens at the token endpoint.
 *
 * The redirect URI must be in the Cognito app client's callback URLs (added 2026-11-28).
 */
export const MOBILE_REDIRECT_URI = 'com.yourmanila.app://auth/callback';

export interface CognitoTokens {
  idToken: string;
  accessToken: string;
  refreshToken?: string;
}

export class SignInCancelledError extends Error {
  constructor() {
    super('Sign-in was cancelled.');
    this.name = 'SignInCancelledError';
  }
}

function base64Url(bytes: Uint8Array): string {
  let s = '';
  bytes.forEach((b) => (s += String.fromCharCode(b)));
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function randomString(byteLength: number): string {
  return base64Url(crypto.getRandomValues(new Uint8Array(byteLength)));
}

async function pkceChallenge(verifier: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
  return base64Url(new Uint8Array(digest));
}

/** Runs the whole browser round trip and returns Cognito tokens. Native platforms only. */
export async function signInWithGoogleNative(): Promise<CognitoTokens> {
  const { domain, userPoolClientId } = environment.cognito;
  const verifier = randomString(48);
  const state = randomString(24);
  const challenge = await pkceChallenge(verifier);

  const authorizeUrl =
    `https://${domain}/oauth2/authorize?` +
    new URLSearchParams({
      identity_provider: 'Google',
      response_type: 'code',
      client_id: userPoolClientId,
      redirect_uri: MOBILE_REDIRECT_URI,
      scope: 'openid email profile',
      state,
      code_challenge: challenge,
      code_challenge_method: 'S256',
    }).toString();

  const callbackUrl = await new Promise<string>((resolve, reject) => {
    const handles: PluginListenerHandle[] = [];
    let settled = false;
    const finish = (fn: () => void) => {
      if (settled) return;
      settled = true;
      handles.forEach((h) => void h.remove());
      fn();
    };

    void (async () => {
      handles.push(
        await App.addListener('appUrlOpen', ({ url }) => {
          if (!url.startsWith(MOBILE_REDIRECT_URI)) return;
          finish(() => resolve(url));
          void Browser.close().catch(() => undefined);
        }),
        // The person closed the browser sheet without finishing.
        await Browser.addListener('browserFinished', () => finish(() => reject(new SignInCancelledError()))),
      );
      try {
        await Browser.open({ url: authorizeUrl, presentationStyle: 'popover' });
      } catch (err) {
        finish(() => reject(err));
      }
    })();
  });

  const params = new URL(callbackUrl.replace(/^com\.yourmanila\.app:\/\//, 'https://callback/')).searchParams;
  const error = params.get('error_description') || params.get('error');
  if (error) throw new Error(error.replace(/\+/g, ' '));
  if (params.get('state') !== state) throw new Error('Sign-in could not be verified. Try again.');
  const code = params.get('code');
  if (!code) throw new Error('Sign-in did not return a code. Try again.');

  const res = await fetch(`https://${domain}/oauth2/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'authorization_code',
      client_id: userPoolClientId,
      code,
      redirect_uri: MOBILE_REDIRECT_URI,
      code_verifier: verifier,
    }).toString(),
  });
  const body = (await res.json().catch(() => ({}))) as {
    id_token?: string;
    access_token?: string;
    refresh_token?: string;
    error?: string;
  };
  if (!res.ok || !body.id_token || !body.access_token) {
    throw new Error(body.error ? `Sign-in failed (${body.error}).` : 'Sign-in failed. Try again.');
  }
  return { idToken: body.id_token, accessToken: body.access_token, refreshToken: body.refresh_token };
}

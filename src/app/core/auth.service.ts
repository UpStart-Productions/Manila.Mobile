import { Injectable, Injector, inject, signal } from '@angular/core';
import { Amplify } from 'aws-amplify';
import {
  confirmResetPassword,
  confirmSignIn,
  fetchAuthSession,
  fetchUserAttributes,
  resetPassword,
  signIn,
  signOut,
} from 'aws-amplify/auth';
import { cognitoUserPoolsTokenProvider } from 'aws-amplify/auth/cognito';
import { decodeJWT } from '@aws-amplify/core';
import { environment } from '../../environments/environment';
import { signInWithGoogleNative } from './google-sign-in';
import { readTokenStorage, useNativeTokenStorage } from './native-token-storage';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { CurrentUser } from './models';
import { setBusinessTimeZone } from './dates';

export type AuthState = 'unknown' | 'authenticated' | 'unauthenticated';

@Injectable({ providedIn: 'root' })
export class AuthService {
  readonly state = signal<AuthState>('unknown');
  readonly currentUser = signal<CurrentUser | null>(null);

  private cachedIdToken: string | null = null;
  private readonly readyPromise: Promise<void>;

  private readonly injector = inject(Injector);

  constructor(private readonly http: HttpClient) {
    Amplify.configure({
      Auth: {
        Cognito: {
          userPoolId: environment.cognito.userPoolId,
          userPoolClientId: environment.cognito.userPoolClientId,
        },
      },
    });
    useNativeTokenStorage((storage) => cognitoUserPoolsTokenProvider.setKeyValueStorage(storage));
    this.readyPromise = this.restoreSession();
  }

  /** Resolves once the initial session check (if any) has completed. */
  ready(): Promise<void> {
    return this.readyPromise;
  }

  isAuthenticated(): boolean {
    return this.state() === 'authenticated';
  }

  /**
   * Picks up the saved session on launch. Amplify refreshes an expired id token with the refresh
   * token (valid for weeks), so a relaunch should never ask for the password again. A failed
   * refresh because the phone is offline or still waking up is retried; only a session Cognito
   * rejects (or no saved session at all) sends the person to the login screen.
   */
  private async restoreSession(): Promise<void> {
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        // Never let a stuck refresh hold the app on a blank screen (the router waits on this).
        const session = await withTimeout(fetchAuthSession(), 8000, 'session check');
        const idToken = session.tokens?.idToken?.toString() ?? null;
        if (!idToken) {
          this.state.set('unauthenticated');
          return;
        }
        this.cachedIdToken = idToken;
        // /users/me first: TenantService.load() needs currentUser for /tenants/mine and slug pick.
        await withTimeout(this.loadCurrentUser(), 10000, 'profile').catch(() => undefined);
        await this.syncTenantWorkspaces();
        this.state.set('authenticated');
        return;
      } catch (err) {
        console.warn('[auth] session restore failed', (err as Error)?.name, (err as Error)?.message);
        if (isSessionRejected(err)) break;
        if ((err as Error)?.name === 'TimeoutError' || attempt === 2) {
          // Slow or no network. The saved session is still good; stay signed in and let requests retry.
          if (await this.hasStoredSession()) {
            this.state.set('authenticated');
            void this.loadCurrentUser().then(() => this.syncTenantWorkspaces()).catch(() => undefined);
            return;
          }
          break;
        }
        await new Promise((r) => setTimeout(r, 800 * (attempt + 1)));
      }
    }
    this.cachedIdToken = null;
    this.state.set('unauthenticated');
  }

  /**
   * True while Amplify still holds a refresh token. Amplify only deletes it when Cognito rejects it
   * (expired, revoked, user disabled), never on network or service errors, so this is the one
   * test for "really signed out".
   */
  async hasStoredSession(): Promise<boolean> {
    const prefix = `CognitoIdentityServiceProvider.${environment.cognito.userPoolClientId}`;
    try {
      const user = await readTokenStorage(`${prefix}.LastAuthUser`);
      if (!user) return false;
      return !!(await readTokenStorage(`${prefix}.${user}.refreshToken`));
    } catch {
      return true; // can't read storage: never treat that as a sign-out
    }
  }

  /**
   * After a 401: get a fresh token. 'refreshed' = retry the call; 'rejected' = Cognito refused the
   * refresh token (the only case that signs out); 'transient' = network/service trouble, stay signed in.
   */
  async recoverFromUnauthorized(): Promise<'refreshed' | 'rejected' | 'transient'> {
    try {
      const session = await fetchAuthSession({ forceRefresh: true });
      const idToken = session.tokens?.idToken?.toString() ?? null;
      if (idToken) {
        this.cachedIdToken = idToken;
        return 'refreshed';
      }
    } catch {
      /* fall through to the storage check */
    }
    return (await this.hasStoredSession()) ? 'transient' : 'rejected';
  }

  async signInWithPassword(
    email: string,
    password: string,
  ): Promise<{ needsNewPassword: boolean }> {
    const result = await signIn({ username: email.trim(), password });
    const step = (result as { nextStep?: { signInStep?: string } }).nextStep?.signInStep;
    const needsNewPassword =
      step === 'CONFIRM_SIGN_IN_WITH_NEW_PASSWORD_REQUIRED' ||
      step === 'CONFIRM_SIGN_IN_WITH_NEW_PASSWORD';
    if (needsNewPassword) {
      return { needsNewPassword: true };
    }
    await this.completeSignIn();
    return { needsNewPassword: false };
  }

  /**
   * Google through the Cognito hosted login in the system browser, then hand the tokens to
   * Amplify's token store so refresh, getIdToken and sign-out work exactly as for a password login.
   */
  async signInWithGoogle(): Promise<void> {
    const tokens = await signInWithGoogleNative();
    const accessToken = decodeJWT(tokens.accessToken);
    const username = (accessToken.payload['username'] as string | undefined) ?? (accessToken.payload.sub as string);
    await cognitoUserPoolsTokenProvider.tokenOrchestrator.setTokens({
      tokens: {
        accessToken,
        idToken: decodeJWT(tokens.idToken),
        refreshToken: tokens.refreshToken,
        clockDrift: 0,
        username,
      },
    });
    await this.completeSignIn();
  }

  async confirmSignInWithNewPassword(newPassword: string): Promise<void> {
    await confirmSignIn({ challengeResponse: newPassword });
    await this.completeSignIn();
  }

  private async completeSignIn(): Promise<void> {
    const { ImpersonationService } = await import('./impersonation.service');
    this.injector.get(ImpersonationService).stop();
    const session = await fetchAuthSession();
    this.cachedIdToken = session.tokens?.idToken?.toString() ?? null;
    await this.loadCurrentUser();
    await this.syncTenantWorkspaces();
    this.state.set('authenticated');
  }

  /** After profile is loaded (needs tenantId / isSuper for slug pick). */
  private async syncTenantWorkspaces(): Promise<void> {
    const { TenantService } = await import('./tenant.service');
    await this.injector.get(TenantService).load();
  }

  async requestPasswordReset(email: string): Promise<{ deliveryMedium: string }> {
    const result = await resetPassword({ username: email.trim() });
    return { deliveryMedium: result.nextStep?.codeDeliveryDetails?.deliveryMedium ?? 'EMAIL' };
  }

  async confirmPasswordReset(
    email: string,
    confirmationCode: string,
    newPassword: string,
  ): Promise<void> {
    await confirmResetPassword({
      username: email.trim(),
      confirmationCode: confirmationCode.trim(),
      newPassword,
    });
  }

  async signOutUser(): Promise<void> {
    const { ImpersonationService } = await import('./impersonation.service');
    this.injector.get(ImpersonationService).stop();
    const { TenantService } = await import('./tenant.service');
    this.injector.get(TenantService).reset();
    this.cachedIdToken = null;
    this.currentUser.set(null);
    try {
      // This device only. A global sign-out revokes every refresh token for the user, which
      // logged the web app out too. Only an explicit Log out on that device should end its session.
      await signOut();
    } catch {
      /* ignore — still clear local state below */
    }
    this.state.set('unauthenticated');
  }

  async getIdToken(): Promise<string | null> {
    try {
      const session = await fetchAuthSession();
      this.cachedIdToken = session.tokens?.idToken?.toString() ?? null;
      if (!this.cachedIdToken) return this.refreshToken();
      return this.cachedIdToken;
    } catch {
      return this.refreshToken();
    }
  }

  private async refreshToken(): Promise<string | null> {
    try {
      const session = await fetchAuthSession({ forceRefresh: true });
      this.cachedIdToken = session.tokens?.idToken?.toString() ?? null;
    } catch {
      this.cachedIdToken = null;
    }
    return this.cachedIdToken;
  }

  async getEmailFromSession(): Promise<string | null> {
    try {
      const attrs = await fetchUserAttributes();
      return attrs.email ?? attrs.preferred_username ?? null;
    } catch {
      return null;
    }
  }

  async loadCurrentUser(): Promise<void> {
    try {
      const user = await firstValueFrom(
        this.http.get<CurrentUser>(`${environment.apiBaseUrl}/users/me`),
      );
      setBusinessTimeZone(user?.timeZone);
      this.currentUser.set(user);
    } catch {
      this.currentUser.set(null);
    }
  }

  /** Called by the auth interceptor on a 401 — drops local session state only. */
  handleUnauthorized(): void {
    void import('./impersonation.service').then(({ ImpersonationService }) =>
      this.injector.get(ImpersonationService).stop(),
    );
    void import('./tenant.service').then(({ TenantService }) => this.injector.get(TenantService).reset());
    this.cachedIdToken = null;
    this.currentUser.set(null);
    this.state.set('unauthenticated');
  }
}

/** Cognito said the refresh token is no good (expired, revoked, user disabled): really signed out. */
function isSessionRejected(err: unknown): boolean {
  const name = (err as { name?: string } | null)?.name ?? '';
  return ['NotAuthorizedException', 'UserNotFoundException', 'UserNotConfirmedException', 'PasswordResetRequiredException'].includes(name);
}

function withTimeout<T>(p: Promise<T>, ms: number, what: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(Object.assign(new Error(`${what} timed out`), { name: 'TimeoutError' })), ms);
    p.then(
      (v) => {
        clearTimeout(timer);
        resolve(v);
      },
      (e) => {
        clearTimeout(timer);
        reject(e);
      },
    );
  });
}

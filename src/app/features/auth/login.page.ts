import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../../core/api.service';
import { AppVersionService } from '../../core/app-version.service';
import { IonContent, IonInput, IonInputPasswordToggle, IonButton, IonSpinner } from '@ionic/angular/standalone';
import { Capacitor } from '@capacitor/core';
import { AuthService } from '../../core/auth.service';
import { SignInCancelledError } from '../../core/google-sign-in';
import { homeUrlFor } from '../../core/shell';
import { DeepLinkService } from '../../core/deep-links';

type Mode = 'signIn' | 'newPassword' | 'resetRequest' | 'resetConfirm' | 'invite' | 'inviteCode';

/** GET /invites/:token (public; the same invite the web's accept-invite page uses). */
interface InviteInfo {
  status: 'valid' | 'expired' | 'accepted';
  email: string;
  firstName: string | null;
  lastName: string | null;
  inviterName: string | null;
  projectName: string | null;
  usesPassword: boolean;
  selfSignup?: boolean;
  workspaceName?: string;
}

@Component({
  selector: 'app-login',
  templateUrl: 'login.page.html',
  styleUrls: ['login.page.scss'],
  imports: [FormsModule, IonContent, IonInput, IonInputPasswordToggle, IonButton, IonSpinner],
})
export class LoginPage {
  email = '';
  password = '';
  newPassword = '';
  confirmNewPassword = '';
  resetCode = '';

  /** Google sign-in needs the system browser and the app's URL scheme, so phones only. */
  readonly googleAvailable = Capacitor.isNativePlatform();

  readonly mode = signal<Mode>('signIn');
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  readonly notice = signal<string | null>(null);

  readonly subtitle = computed(() => {
    switch (this.mode()) {
      case 'resetRequest':
      case 'resetConfirm':
        return 'Reset your password';
      case 'newPassword':
        return 'Choose a new password';
      case 'invite':
        return this.invite()?.selfSignup ? 'Welcome to Manila' : 'You’re invited';
      case 'inviteCode':
        return 'Set up your account';
      default:
        return 'Log in to your workspace';
    }
  });

  /** A Manila link that opened the app while signed out: it opens once the person is in. */
  private readonly deepLinks = inject(DeepLinkService);

  private readonly api = inject(ApiService);
  readonly appVersion = inject(AppVersionService).snapshot;
  /** Invite link token (/accept-invite?token=…). */
  private inviteToken = inject(ActivatedRoute).snapshot.queryParamMap.get('token');
  /** The code from the invite email, for "I have an invite code" (a fresh install can't get the link). */
  inviteCode = '';
  readonly invite = signal<InviteInfo | null>(null);
  firstName = '';
  lastName = '';

  /** One line under the title: who invited them to what. */
  readonly inviteIntro = computed(() => {
    const i = this.invite();
    if (!i) return '';
    if (i.selfSignup) return `Your workspace, ${i.workspaceName ?? 'Manila'}, is ready. Create a password to finish setting up.`;
    const who = i.inviterName || 'Someone';
    return i.projectName ? `${who} shared ${i.projectName} with you. Set a password to get started.` : `${who} invited you to ${i.workspaceName ?? 'Manila'}. Set a password to get started.`;
  });

  constructor(
    private readonly authService: AuthService,
    private readonly router: Router,
  ) {
    if (this.inviteToken) {
      this.mode.set('invite');
      void this.loadInvite(this.inviteToken);
    }
  }

  private async loadInvite(token: string): Promise<void> {
    await this.run(async () => {
      try {
        const info = await firstValueFrom(this.api.get<InviteInfo>(`/invites/${encodeURIComponent(token)}`));
        if (info.status === 'accepted') return this.inviteDone(info.email, 'You already accepted this invitation. Log in with your email and password.');
        if (info.status === 'expired') {
          throw new Error(info.selfSignup ? 'This setup link has expired. Sign up again on yourmanila.app to get a new one.' : 'This invitation has expired. Ask the person who sent it for a new one.');
        }
        this.invite.set(info);
        this.firstName = info.firstName ?? '';
        this.lastName = info.lastName ?? '';
      } catch (err) {
        throw new Error(serverMessage(err) ?? (err instanceof Error && !(err instanceof HttpErrorResponse) ? err.message : 'This invitation link is not valid.'));
      }
    });
  }

  startInviteCode(): void {
    this.error.set(null);
    this.notice.set(null);
    this.mode.set('inviteCode');
  }

  /** Email + code from the invite email → the same invite step the link opens. */
  async redeemInviteCode(): Promise<void> {
    if (!this.email || !this.inviteCode) return;
    const found: { token?: string } = {};
    await this.run(async () => {
      try {
        found.token = (await firstValueFrom(this.api.post<{ token: string }>('/invites/code', { email: this.email.trim(), code: this.inviteCode.trim() }))).token;
      } catch (err) {
        throw new Error(serverMessage(err) ?? 'That did not work. Try again.');
      }
    });
    if (!found.token) return;
    this.inviteToken = found.token;
    this.mode.set('invite');
    await this.loadInvite(found.token);
  }

  async acceptInvite(): Promise<void> {
    const info = this.invite();
    if (!info || !this.inviteToken) return;
    if (info.usesPassword && this.newPassword !== this.confirmNewPassword) {
      this.error.set('Those passwords do not match.');
      return;
    }
    await this.run(async () => {
      let email: string;
      try {
        const res = await firstValueFrom(
          this.api.post<{ email: string }>(`/invites/${encodeURIComponent(this.inviteToken!)}/accept`, {
            firstName: this.firstName.trim(),
            lastName: this.lastName.trim(),
            ...(info.usesPassword ? { password: this.newPassword } : {}),
          }),
        );
        email = res.email;
      } catch (err) {
        throw new Error(serverMessage(err) ?? 'That did not work. Try again.');
      }
      if (!info.usesPassword) return this.inviteDone(email, 'You’re all set. Log in to continue.');
      // The invite may have opened while someone else was signed in on this phone.
      if (this.authService.isAuthenticated()) await this.authService.signOutUser();
      await this.authService.signInWithPassword(email, this.newPassword);
      await this.router.navigateByUrl(homeUrlFor(this.authService.currentUser()), { replaceUrl: true });
    });
  }

  /** Leave the invite step for plain log in, with the email filled in. */
  private inviteDone(email: string, notice: string): void {
    this.invite.set(null);
    this.email = email;
    this.mode.set('signIn');
    this.notice.set(notice);
  }

  async signIn(): Promise<void> {
    if (!this.email || !this.password) return;
    await this.run(async () => {
      const result = await this.authService.signInWithPassword(this.email, this.password);
      if (result.needsNewPassword) {
        this.mode.set('newPassword');
        return;
      }
      await this.router.navigateByUrl(homeUrlFor(this.authService.currentUser()), { replaceUrl: true });
      await this.deepLinks.openPending();
    });
  }

  async signInWithGoogle(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      await this.authService.signInWithGoogle();
      await this.router.navigateByUrl(homeUrlFor(this.authService.currentUser()), { replaceUrl: true });
      await this.deepLinks.openPending();
    } catch (err) {
      if (!(err instanceof SignInCancelledError)) this.error.set(this.friendlyError(err));
    } finally {
      this.loading.set(false);
    }
  }

  async setNewPassword(): Promise<void> {
    if (this.newPassword !== this.confirmNewPassword) {
      this.error.set('Those passwords do not match.');
      return;
    }
    await this.run(async () => {
      await this.authService.confirmSignInWithNewPassword(this.newPassword);
      await this.router.navigateByUrl(homeUrlFor(this.authService.currentUser()), { replaceUrl: true });
      await this.deepLinks.openPending();
    });
  }

  startReset(): void {
    this.error.set(null);
    this.notice.set(null);
    this.mode.set('resetRequest');
  }

  backToSignIn(): void {
    this.error.set(null);
    this.mode.set('signIn');
  }

  async requestReset(): Promise<void> {
    await this.run(async () => {
      await this.authService.requestPasswordReset(this.email);
      this.mode.set('resetConfirm');
    });
  }

  async confirmReset(): Promise<void> {
    await this.run(async () => {
      await this.authService.confirmPasswordReset(this.email, this.resetCode, this.newPassword);
      this.password = '';
      this.newPassword = '';
      this.resetCode = '';
      this.mode.set('signIn');
      this.notice.set('Your password was reset. Log in with your new password.');
    });
  }

  private async run(work: () => Promise<void>): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      await work();
    } catch (err) {
      this.error.set(this.friendlyError(err));
    } finally {
      this.loading.set(false);
    }
  }

  private friendlyError(err: unknown): string {
    const message = err instanceof Error ? err.message : '';
    const name = (err as { name?: string } | null)?.name ?? '';
    if (/incorrect username or password/i.test(message) || name === 'NotAuthorizedException') {
      return 'That email and password do not match.';
    }
    if (/user does not exist/i.test(message) || name === 'UserNotFoundException') {
      return 'We could not find an account with that email.';
    }
    if (name === 'CodeMismatchException') return 'That code is not right. Check the email and try again.';
    if (name === 'ExpiredCodeException') return 'That code has expired. Ask for a new one.';
    if (name === 'LimitExceededException') return 'Too many tries. Wait a few minutes and try again.';
    if (name === 'InvalidPasswordException') return message.replace(/^.*?:\s*/, '') || 'That password is not strong enough.';
    if (/network/i.test(message)) return 'You appear to be offline. Check your connection.';
    return message || 'Something went wrong. Try again.';
  }
}

/** The API's reason (Nest sends { message: string | string[] }). */
function serverMessage(err: unknown): string | null {
  const m = (err as { error?: { message?: string | string[] } })?.error?.message;
  if (Array.isArray(m)) return m.join(' ');
  return typeof m === 'string' && m.trim() ? m : null;
}

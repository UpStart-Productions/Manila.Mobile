import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { IonContent, IonInput, IonInputPasswordToggle, IonButton, IonSpinner } from '@ionic/angular/standalone';
import { Capacitor } from '@capacitor/core';
import { AuthService } from '../../core/auth.service';
import { SignInCancelledError } from '../../core/google-sign-in';
import { homeUrlFor } from '../../core/shell';
import { DeepLinkService } from '../../core/deep-links';

type Mode = 'signIn' | 'newPassword' | 'resetRequest' | 'resetConfirm';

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
      default:
        return 'Log in to your workspace';
    }
  });

  /** A Manila link that opened the app while signed out: it opens once the person is in. */
  private readonly deepLinks = inject(DeepLinkService);

  constructor(
    private readonly authService: AuthService,
    private readonly router: Router,
  ) {}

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

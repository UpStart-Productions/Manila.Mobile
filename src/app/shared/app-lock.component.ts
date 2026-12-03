import { Component, inject } from '@angular/core';
import { Router } from '@angular/router';
import { AlertController, IonButton } from '@ionic/angular/standalone';
import { AppLockService } from '../core/app-lock.service';
import { AuthService } from '../core/auth.service';
import { PushService } from '../core/push.service';

/** Covers the whole app while the app lock is up (core/app-lock.service.ts). Mounted once in app.component. */
@Component({
  selector: 'app-lock-screen',
  imports: [IonButton],
  styleUrls: ['app-lock.component.scss'],
  template: `
    <div class="lock-wrap">
      <img src="assets/brand/manila-logo.svg" alt="Manila" class="lock-logo" />
      <p class="t-secondary t-muted">Manila is locked</p>
      <ion-button expand="block" (click)="appLock.unlock()">Unlock with {{ appLock.biometryLabel() ?? 'passcode' }}</ion-button>
      <ion-button fill="clear" size="small" expand="block" (click)="logOut()">Log out</ion-button>
    </div>
  `,
})
export class AppLockComponent {
  readonly appLock = inject(AppLockService);
  private readonly auth = inject(AuthService);
  private readonly push = inject(PushService);
  private readonly router = inject(Router);
  private readonly alerts = inject(AlertController);

  /** Same confirm as More > Log out. Signing out also clears the lock. */
  async logOut(): Promise<void> {
    const alert = await this.alerts.create({
      header: 'Log out of Manila?',
      buttons: [
        { text: 'Cancel', role: 'cancel' },
        {
          text: 'Log out',
          role: 'destructive',
          handler: async () => {
            await this.push.stop();
            await this.auth.signOutUser();
            await this.router.navigateByUrl('/login', { replaceUrl: true });
          },
        },
      ],
    });
    await alert.present();
  }
}

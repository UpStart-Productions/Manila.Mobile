import { Component } from '@angular/core';
import { Router } from '@angular/router';
import {
  IonHeader,
  IonToolbar,
  IonTitle,
  IonContent,
  IonList,
  IonItem,
  IonLabel,
  IonNote,
  AlertController,
} from '@ionic/angular/standalone';
import { LucideAngularModule } from 'lucide-angular';
import { AuthService } from '../../core/auth.service';
import { AppVersionService } from '../../core/app-version.service';
import { initials } from '../../shared/initials';

@Component({
  selector: 'app-more',
  templateUrl: 'more.page.html',
  styleUrls: ['more.page.scss'],
  imports: [LucideAngularModule, IonHeader, IonToolbar, IonTitle, IonContent, IonList, IonItem, IonLabel, IonNote],
})
export class MorePage {
  readonly initials = initials;
  readonly user = this.authService.currentUser;
  readonly appVersion = this.appVersionService.snapshot;

  constructor(
    private readonly authService: AuthService,
    private readonly appVersionService: AppVersionService,
    private readonly router: Router,
    private readonly alerts: AlertController,
  ) {}

  async signOut(): Promise<void> {
    const alert = await this.alerts.create({
      header: 'Log out of Manila?',
      buttons: [
        { text: 'Cancel', role: 'cancel' },
        {
          text: 'Log out',
          role: 'destructive',
          handler: async () => {
            await this.authService.signOutUser();
            await this.router.navigateByUrl('/login', { replaceUrl: true });
          },
        },
      ],
    });
    await alert.present();
  }
}

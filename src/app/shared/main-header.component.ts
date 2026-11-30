import { Component, Input, OnInit, inject } from '@angular/core';
import { IonHeader, IonToolbar } from '@ionic/angular/standalone';
import { LucideAngularModule } from 'lucide-angular';
import { MenuItem, OverlaysService } from '../core/overlays.service';
import { NotificationsService } from '../core/notifications.service';

/**
 * Header for the top-level tab screens (Asana style): large title on the left; Search,
 * Notifications (with unread badge) and an optional ••• menu for this screen on the right.
 */
@Component({
  selector: 'app-main-header',
  imports: [IonHeader, IonToolbar, LucideAngularModule],
  template: `
    <ion-header>
      <ion-toolbar>
        <div class="manila-toolbar-row">
          <h1 class="t-title">{{ title }}</h1>
          <div class="manila-toolbar-actions">
            <button type="button" class="manila-icon-btn" aria-label="Search" (click)="overlays.openSearch()">
              <i-lucide name="search" [size]="22"></i-lucide>
            </button>
            <button type="button" class="manila-icon-btn" [attr.aria-label]="bellLabel()" (click)="openNotifications()">
              <i-lucide name="bell" [size]="22"></i-lucide>
              @if (notifications.unread() > 0) {
                <span class="manila-badge">{{ notifications.unread() > 99 ? '99+' : notifications.unread() }}</span>
              }
            </button>
            @if (menu?.length) {
              <button type="button" class="manila-icon-btn" aria-label="More options" (click)="overlays.openMenu(title, menu!)">
                <i-lucide name="ellipsis" [size]="22"></i-lucide>
              </button>
            }
          </div>
        </div>
      </ion-toolbar>
    </ion-header>
  `,
})
export class MainHeaderComponent implements OnInit {
  @Input({ required: true }) title!: string;
  /** This screen's ••• options; the button is hidden when there are none. */
  @Input() menu?: MenuItem[];

  readonly overlays = inject(OverlaysService);
  readonly notifications = inject(NotificationsService);

  ngOnInit(): void {
    void this.notifications.refreshUnread();
  }

  bellLabel(): string {
    const n = this.notifications.unread();
    return n ? `Notifications, ${n} unread` : 'Notifications';
  }

  async openNotifications(): Promise<void> {
    await this.overlays.openNotifications();
  }
}

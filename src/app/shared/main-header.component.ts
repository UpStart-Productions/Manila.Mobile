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
    <ion-header class="main-header">
      <ion-toolbar>
        <div class="row">
          <h1 class="title">{{ title }}</h1>
          <div class="actions">
            <button type="button" class="icon-btn" aria-label="Search" (click)="overlays.openSearch()">
              <i-lucide name="search" [size]="22"></i-lucide>
            </button>
            <button type="button" class="icon-btn" [attr.aria-label]="bellLabel()" (click)="openNotifications()">
              <i-lucide name="bell" [size]="22"></i-lucide>
              @if (notifications.unread() > 0) {
                <span class="badge">{{ notifications.unread() > 99 ? '99+' : notifications.unread() }}</span>
              }
            </button>
            @if (menu?.length) {
              <button type="button" class="icon-btn" aria-label="More options" (click)="overlays.openMenu(title, menu!)">
                <i-lucide name="ellipsis" [size]="22"></i-lucide>
              </button>
            }
          </div>
        </div>
      </ion-toolbar>
    </ion-header>
  `,
  styles: [
    `
      .main-header ion-toolbar {
        --background: var(--manila-page);
        --border-width: 0;
        --padding-start: 1.25rem;
        --padding-end: 0.75rem;
        --min-height: 3.25rem;
      }
      .row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 0.5rem;
      }
      .title {
        margin: 0;
        font-size: 1.375rem;
        font-weight: 700;
        letter-spacing: -0.02em;
        color: var(--manila-navy);
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .actions {
        display: flex;
        align-items: center;
        gap: 0.125rem;
        flex: 0 0 auto;
      }
      .icon-btn {
        position: relative;
        width: 2.5rem;
        height: 2.5rem;
        display: flex;
        align-items: center;
        justify-content: center;
        border: 0;
        border-radius: 50%;
        background: transparent;
        color: var(--manila-navy-text);
        -webkit-tap-highlight-color: transparent;
      }
      .icon-btn:active {
        background: var(--manila-ocean-50);
      }
      .badge {
        position: absolute;
        top: 0.125rem;
        left: 1.375rem;
        min-width: 0.875rem;
        height: 1rem;
        padding: 0 0.25rem;
        border-radius: 999px;
        background: var(--manila-coral);
        color: #ffffff;
        font-size: 0.625rem;
        font-weight: 700;
        line-height: 1rem;
        text-align: center;
        border: 2px solid var(--manila-page);
        box-sizing: content-box;
      }
    `,
  ],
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

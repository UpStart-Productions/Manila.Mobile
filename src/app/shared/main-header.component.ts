import { Component, Input, inject } from '@angular/core';
import { IonHeader, IonToolbar } from '@ionic/angular/standalone';
import { LucideAngularModule } from 'lucide-angular';
import { MenuItem, OverlaysService } from '../core/overlays.service';
import { HeaderToolsComponent } from './header-tools.component';

/**
 * Header for the top-level tab screens (Asana style): large title on the left; Search, Notifications
 * (with unread badge) and an optional ••• menu for this screen on the right.
 */
@Component({
  selector: 'app-main-header',
  imports: [IonHeader, IonToolbar, LucideAngularModule, HeaderToolsComponent],
  template: `
    <ion-header>
      <ion-toolbar>
        <div class="manila-toolbar-row">
          @if (brand) {
            <img src="assets/brand/manila-logo.svg" alt="Manila" class="manila-toolbar-logo" />
          } @else {
            <h1 class="t-title">{{ title }}</h1>
          }
          <div class="manila-toolbar-actions">
            <app-header-tools></app-header-tools>
            @if (menu?.length) {
              <button type="button" class="manila-icon-btn" aria-label="More options" (click)="overlays.openMenu(menu!)">
                <i-lucide name="ellipsis" [size]="22"></i-lucide>
              </button>
            }
          </div>
        </div>
      </ion-toolbar>
    </ion-header>
  `,
})
export class MainHeaderComponent {
  @Input({ required: true }) title!: string;
  /** Home (and similar): wordmark instead of the screen title. */
  @Input() brand = false;
  /** This screen's ••• options; the button is hidden when there are none. */
  @Input() menu?: MenuItem[];

  readonly overlays = inject(OverlaysService);
}
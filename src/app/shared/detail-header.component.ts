import { Component, EventEmitter, Input, Output, inject } from '@angular/core';
import { IonHeader, IonToolbar, IonButtons, IonBackButton } from '@ionic/angular/standalone';
import { LucideAngularModule } from 'lucide-angular';
import { MenuItem, OverlaysService } from '../core/overlays.service';

/**
 * Header for screens opened from a tab (no tab bar): back on the left, then an optional
 * primary action pill (like Asana's "Mark complete"), Search, and a ••• menu.
 */
@Component({
  selector: 'app-detail-header',
  imports: [IonHeader, IonToolbar, IonButtons, IonBackButton, LucideAngularModule],
  template: `
    <ion-header>
      <ion-toolbar>
        <ion-buttons slot="start">
          <ion-back-button [defaultHref]="backHref" text=""></ion-back-button>
        </ion-buttons>
        @if (title) {
          <h1 class="t-title t-ellipsis manila-detail-title">{{ title }}</h1>
        }
        <div class="manila-toolbar-actions" slot="end">
          @if (primaryLabel) {
            <button type="button" class="manila-header-pill" [class.is-done]="primaryDone" [disabled]="primaryBusy" (click)="primary.emit()">
              @if (primaryIcon) {
                <i-lucide [name]="primaryIcon" [size]="18"></i-lucide>
              }
              {{ primaryLabel }}
            </button>
          }
          <button type="button" class="manila-icon-btn" aria-label="Search" (click)="overlays.openSearch()">
            <i-lucide name="search" [size]="22"></i-lucide>
          </button>
          @if (menu?.length) {
            <button type="button" class="manila-icon-btn" aria-label="More options" (click)="overlays.openMenu(menuTitle, menu!)">
              <i-lucide name="ellipsis" [size]="22"></i-lucide>
            </button>
          }
        </div>
      </ion-toolbar>
    </ion-header>
  `,
})
export class DetailHeaderComponent {
  @Input() backHref = '/tabs/home';
  /** Screen title, shown in line just right of the back arrow. */
  @Input() title?: string;
  @Input() primaryLabel?: string;
  @Input() primaryIcon?: string;
  @Input() primaryDone = false;
  @Input() primaryBusy = false;
  @Input() menu?: MenuItem[];
  @Input() menuTitle?: string;
  @Output() readonly primary = new EventEmitter<void>();

  readonly overlays = inject(OverlaysService);
}

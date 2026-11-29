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
    <ion-header class="detail-header">
      <ion-toolbar>
        <ion-buttons slot="start">
          <ion-back-button [defaultHref]="backHref" text=""></ion-back-button>
        </ion-buttons>
        @if (title) {
          <h1 class="title">{{ title }}</h1>
        }
        <div class="end" slot="end">
          @if (primaryLabel) {
            <button type="button" class="pill" [class.is-done]="primaryDone" [disabled]="primaryBusy" (click)="primary.emit()">
              @if (primaryIcon) {
                <i-lucide [name]="primaryIcon" [size]="18"></i-lucide>
              }
              {{ primaryLabel }}
            </button>
          }
          <button type="button" class="icon-btn" aria-label="Search" (click)="overlays.openSearch()">
            <i-lucide name="search" [size]="22"></i-lucide>
          </button>
          @if (menu?.length) {
            <button type="button" class="icon-btn" aria-label="More options" (click)="overlays.openMenu(menuTitle, menu!)">
              <i-lucide name="ellipsis" [size]="22"></i-lucide>
            </button>
          }
        </div>
      </ion-toolbar>
    </ion-header>
  `,
  styles: [
    `
      .detail-header ion-toolbar {
        --background: var(--manila-page);
        --border-width: 0;
        --padding-end: 0.75rem;
      }
      .title {
        margin: 0;
        padding-left: 0.125rem;
        font-size: 1.375rem;
        font-weight: 700;
        letter-spacing: -0.01em;
        color: var(--manila-navy);
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      ion-back-button {
        --color: var(--manila-navy-text);
        --icon-font-size: 1.625rem;
      }
      .end {
        display: flex;
        align-items: center;
        gap: 0.25rem;
      }
      .pill {
        display: inline-flex;
        align-items: center;
        gap: 0.375rem;
        height: 2.25rem;
        padding: 0 0.875rem;
        margin-right: 0.25rem;
        border: 1px solid #cfdde8;
        border-radius: 999px;
        background: #ffffff;
        color: var(--manila-navy);
        font: inherit;
        font-size: 0.9375rem;
        font-weight: 600;
      }
      .pill.is-done {
        border-color: transparent;
        background: #e3f3ea;
        color: var(--ion-color-success);
      }
      .pill:disabled {
        opacity: 0.6;
      }
      .icon-btn {
        width: 2.5rem;
        height: 2.5rem;
        display: flex;
        align-items: center;
        justify-content: center;
        border: 0;
        border-radius: 50%;
        background: transparent;
        color: var(--manila-navy-text);
      }
      .icon-btn:active {
        background: var(--manila-ocean-50);
      }
    `,
  ],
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

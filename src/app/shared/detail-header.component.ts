import { Component, EventEmitter, Input, Output, inject } from '@angular/core';
import { Router } from '@angular/router';
import { IonHeader, IonToolbar, IonButtons, IonBackButton, IonTitle } from '@ionic/angular/standalone';
import { LucideAngularModule } from 'lucide-angular';
import { MenuItem, OverlaysService } from '../core/overlays.service';
import { leaveDrillIn } from '../core/nav';
import { HeaderToolsComponent } from './header-tools.component';

/**
 * Header for screens opened from a tab (no tab bar): back on the left, then an optional
 * primary action pill (like Asana's "Mark complete"), and a ••• menu.
 */
@Component({
  selector: 'app-detail-header',
  host: {
    '[class.has-band]': '!!band',
    '[class.manila-detail-large-title]': 'largeTitle',
    '[style.--manila-band]': 'band',
  },
  imports: [IonHeader, IonToolbar, IonButtons, IonBackButton, IonTitle, LucideAngularModule, HeaderToolsComponent],
  template: `
    <ion-header>
      <ion-toolbar class="manila-detail-toolbar">
        <ion-buttons slot="start" class="manila-detail-start">
          <ion-back-button [defaultHref]="backHref" text="" (click)="onBackPress($event)"></ion-back-button>
        </ion-buttons>
        <!-- The title goes in the toolbar's middle slot, which takes all the room the icons don't
             use. (Inside the start buttons it only got a share of the width and was cut off.) -->
        @if (title && !largeTitle) {
          <button type="button" class="manila-detail-title-btn t-title t-ellipsis" (click)="goBack()">{{ title }}</button>
        }
        @if (title && largeTitle) {
          <ion-title class="manila-detail-title-hit" role="button" tabindex="0" (click)="goBack()" (keyup.enter)="goBack()">{{ title }}</ion-title>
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
          @if (headerIcon) {
            <button type="button" class="manila-icon-btn" [attr.aria-label]="headerIconLabel ?? headerIcon" (click)="headerIconClick.emit()">
              <i-lucide [name]="headerIcon" [size]="22"></i-lucide>
            </button>
          }
          <!-- Screen extras (board members) first, then search and the bell, then ••• -->
          <ng-content select="[headerEnd]"></ng-content>
          <app-header-tools [showBell]="showBell"></app-header-tools>
          @if (menu?.length) {
            <button type="button" class="manila-icon-btn" aria-label="More options" (click)="overlays.openMenu(menu!)">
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
  /**
   * iOS large title: the page shows the title big at the top of its content (an
   * <ion-header collapse="condense">), and it shrinks into this bar as you scroll, like Asana.
   */
  @Input() largeTitle = false;
  @Input() primaryLabel?: string;
  @Input() primaryIcon?: string;
  @Input() primaryDone = false;
  @Input() primaryBusy = false;
  @Input() menu?: MenuItem[];
  /** Show the notifications bell (on by default; a project board hides it). */
  @Input() showBell = true;
  /** Background colour for the header (a project's light colour band). */
  @Input() band?: string | null;
  /** Lucide icon name for an extra action left of search and the bell (visit calendar, etc.). */
  @Input() headerIcon?: string;
  @Input() headerIconLabel?: string;
  @Output() readonly headerIconClick = new EventEmitter<void>();
  @Output() readonly primary = new EventEmitter<void>();

  private readonly router = inject(Router);
  readonly overlays = inject(OverlaysService);

  onBackPress(event: Event): void {
    event.preventDefault();
    event.stopPropagation();
    this.goBack();
  }

  goBack(): void {
    void leaveDrillIn(this.router, this.backHref);
  }
}
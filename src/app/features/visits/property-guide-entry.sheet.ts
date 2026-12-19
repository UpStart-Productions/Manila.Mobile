import { Component, Input, inject } from '@angular/core';
import { IonButton, IonButtons, IonContent, IonHeader, IonTitle, IonToolbar, ModalController } from '@ionic/angular/standalone';
import { LucideAngularModule } from 'lucide-angular';
import { PropertyGuideItem } from '../../core/models';
import { resolveAssetUrl } from '../../core/asset-url.util';
import { DynamicLucideComponent } from '../../shared/dynamic-lucide.component';
import { guideFields, guideHasBody } from './property-guide.util';
import { RichContentComponent } from '../../shared/rich-text/rich-content.component';

/** One property guide entry: photo, a standard entry's fields (Wi-Fi network and password…) and instructions. */
@Component({
  selector: 'app-property-guide-entry-sheet',
  imports: [LucideAngularModule, DynamicLucideComponent, RichContentComponent, IonHeader, IonToolbar, IonTitle, IonButtons, IonButton, IonContent],
  template: `
    <ion-header class="manila-surface">
      <ion-toolbar>
        <ion-title>
          <span class="manila-guide-entry-title">
            <app-dynamic-lucide [name]="entry.icon" [size]="20" />
            <span>{{ entry.topic }}</span>
          </span>
        </ion-title>
        <ion-buttons slot="end">
          <ion-button (click)="close()" aria-label="Close"><i-lucide name="x" [size]="24"></i-lucide></ion-button>
        </ion-buttons>
      </ion-toolbar>
    </ion-header>
    <ion-content class="manila-surface guide-sheet-content">
      @if (entry.photoUrl; as photo) {
        <img class="manila-photo manila-photo--lg" [src]="resolveAssetUrl(photo, 'md')" alt="" loading="lazy" />
      }
      @if (fields.length) {
        <div class="manila-page-pad guide-body">
          <div class="manila-facts">
            @for (f of fields; track f.key) {
              <div>{{ f.label }}<span class="manila-facts__value">{{ f.value }}</span></div>
            }
          </div>
        </div>
      }
      @if (guideHasBody(entry.body)) {
        <div class="manila-page-pad guide-body">
          <app-rich-content [content]="entry.body" />
        </div>
      } @else if (!entry.photoUrl && !fields.length) {
        <div class="manila-page-pad">
          <p class="t-secondary t-muted">No details for this topic yet.</p>
        </div>
      }
    </ion-content>
  `,
  styles: [
    `
      /* Half-height sheet: scroll photo + body; pad for home indicator when dragged to full height. */
      .guide-sheet-content {
        --padding-bottom: calc(var(--space-4) + var(--ion-safe-area-bottom, 0px));
      }
      .guide-body {
        padding-top: var(--space-4);
      }
      /* Title row when an admin picked an icon for this guide entry. */
      .manila-guide-entry-title {
        display: inline-flex;
        align-items: center;
        gap: var(--space-2);
        min-width: 0;
      }
      .manila-guide-entry-title > span {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
    `,
  ],
})
export class PropertyGuideEntrySheet {
  @Input({ required: true }) entry!: PropertyGuideItem;

  readonly resolveAssetUrl = resolveAssetUrl;
  get fields() {
    return guideFields(this.entry.fields);
  }
  readonly guideHasBody = guideHasBody;
  private readonly modal = inject(ModalController);

  close(): void {
    void this.modal.dismiss();
  }
}
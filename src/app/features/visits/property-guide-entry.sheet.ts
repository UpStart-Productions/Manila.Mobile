import { Component, Input, inject } from '@angular/core';
import { IonButton, IonButtons, IonContent, IonHeader, IonTitle, IonToolbar, ModalController } from '@ionic/angular/standalone';
import { LucideAngularModule } from 'lucide-angular';
import { PropertyGuideItem } from '../../core/models';
import { resolveAssetUrl } from '../../core/asset-url.util';

/** One property guide topic: photo and instructions. */
@Component({
  selector: 'app-property-guide-entry-sheet',
  imports: [LucideAngularModule, IonHeader, IonToolbar, IonTitle, IonButtons, IonButton, IonContent],
  template: `
    <ion-header>
      <ion-toolbar>
        <ion-title>{{ entry.topic }}</ion-title>
        <ion-buttons slot="end">
          <ion-button (click)="close()" aria-label="Close"><i-lucide name="x" [size]="24"></i-lucide></ion-button>
        </ion-buttons>
      </ion-toolbar>
    </ion-header>
    <ion-content>
      @if (entry.photoUrl; as photo) {
        <img class="manila-photo manila-photo--lg" [src]="resolveAssetUrl(photo)" alt="" />
      }
      @if (entry.body) {
        <div class="manila-page-pad guide-body">
          <p class="t-body t-pre">{{ entry.body }}</p>
        </div>
      } @else if (!entry.photoUrl) {
        <div class="manila-page-pad">
          <p class="t-secondary t-muted">No details for this topic yet.</p>
        </div>
      }
    </ion-content>
  `,
  styles: [
    `
      /* Layout-only: text below a full-width guide photo. */
      .guide-body {
        padding-top: var(--space-4);
      }
    `,
  ],
})
export class PropertyGuideEntrySheet {
  @Input({ required: true }) entry!: PropertyGuideItem;

  readonly resolveAssetUrl = resolveAssetUrl;
  private readonly modal = inject(ModalController);

  close(): void {
    void this.modal.dismiss();
  }
}
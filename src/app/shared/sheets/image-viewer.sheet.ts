import { Component, Input, inject } from '@angular/core';
import { IonButton, IonButtons, IonContent, IonHeader, IonToolbar, ModalController } from '@ionic/angular/standalone';
import { LucideAngularModule } from 'lucide-angular';

/** Full-screen photo from a message or thread. */
@Component({
  selector: 'app-image-viewer-sheet',
  imports: [LucideAngularModule, IonHeader, IonToolbar, IonButtons, IonButton, IonContent],
  template: `
    <ion-header>
      <ion-toolbar>
        <ion-buttons slot="end">
          <ion-button (click)="close()" aria-label="Close"><i-lucide name="x" [size]="24"></i-lucide></ion-button>
        </ion-buttons>
      </ion-toolbar>
    </ion-header>
    <ion-content class="viewer-body">
      <img class="viewer-photo" [src]="src" [alt]="alt" />
    </ion-content>
  `,
  styles: [
    `
      /* Layout-only: full width, natural height, flush under the toolbar (tall photos scroll). */
      .viewer-body {
        --background: var(--manila-page);
      }
      .viewer-photo {
        display: block;
        width: 100%;
        height: auto;
      }
    `,
  ],
})
export class ImageViewerSheet {
  @Input({ required: true }) src!: string;
  @Input() alt = 'Photo';

  private readonly modal = inject(ModalController);

  close(): void {
    void this.modal.dismiss();
  }
}
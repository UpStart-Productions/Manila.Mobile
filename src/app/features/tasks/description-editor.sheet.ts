import { Component, Input, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { IonHeader, IonToolbar, IonTitle, IonButtons, IonButton, IonContent, ModalController } from '@ionic/angular/standalone';
import { LucideAngularModule } from 'lucide-angular';
import { RichTextEditorComponent } from '../../shared/rich-text/rich-text-editor.component';
import { RichTextToolbarComponent } from '../../shared/rich-text/rich-text-toolbar.component';

/** Full-screen description editor: rich text, formatting bar on the keyboard. */
@Component({
  selector: 'app-description-editor',
  imports: [
    FormsModule,
    LucideAngularModule,
    IonHeader,
    IonToolbar,
    IonTitle,
    IonButtons,
    IonButton,
    IonContent,
    RichTextEditorComponent,
    RichTextToolbarComponent,
  ],
  template: `
    <ion-header class="manila-surface">
      <ion-toolbar>
        <ion-title>Description</ion-title>
        <ion-buttons slot="end">
          <ion-button (click)="cancel()" aria-label="Close"><i-lucide name="x" [size]="24"></i-lucide></ion-button>
        </ion-buttons>
      </ion-toolbar>
    </ion-header>
    <ion-content class="manila-surface manila-list-content">
      <div class="manila-page-pad">
        <app-rich-text-editor [(ngModel)]="html" [autofocus]="true" [mentions]="{ projectId: projectId }" placeholder="What is this task about?"></app-rich-text-editor>
      </div>
      <div class="manila-page-pad manila-form-actions">
        <ion-button expand="block" (click)="save()">Save</ion-button>
      </div>
    </ion-content>
    <app-rich-text-toolbar></app-rich-text-toolbar>
  `,
})
export class DescriptionEditorSheet {
  /** Current description HTML. */
  @Input() html = '';
  /** Scopes @mention suggestions to the task's project. */
  @Input() projectId: string | null = null;
  private readonly modal = inject(ModalController);

  save(): void {
    this.blur();
    void this.modal.dismiss(this.html, 'save');
  }

  cancel(): void {
    this.blur();
    void this.modal.dismiss(null, 'cancel');
  }

  /** Close the keyboard with the editor so it doesn't jump to the comment box underneath. */
  private blur(): void {
    (document.activeElement as HTMLElement | null)?.blur?.();
  }
}

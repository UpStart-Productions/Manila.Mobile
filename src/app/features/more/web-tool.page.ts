import { Component, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { IonContent } from '@ionic/angular/standalone';
import { Browser } from '@capacitor/browser';
import { LucideAngularModule } from 'lucide-angular';
import { DetailHeaderComponent } from '../../shared/detail-header.component';
import { OverlaysService } from '../../core/overlays.service';
import { TOOLS } from '../../core/tools';
import { WEB_APP_URL } from '../../core/record-links';

/** A More-grid tool that isn't in the app yet—placeholder so we ship mobile work later. */
@Component({
  selector: 'app-web-tool',
  imports: [LucideAngularModule, DetailHeaderComponent, IonContent],
  template: `
    <app-detail-header backHref="/tabs/more" [title]="tool?.label"></app-detail-header>
    <ion-content class="manila-list-content">
      <div class="manila-state">
        <div class="manila-state-icon"><i-lucide [name]="tool?.icon ?? 'info'" [size]="26"></i-lucide></div>
        <h2>Coming to the app</h2>
        <p>{{ tool?.blurb }} For now you can open it on the web or ask Mani.</p>
        <div class="web-tool-actions">
          <button type="button" class="manila-btn manila-btn--primary manila-btn--block" (click)="openWeb()">
            <i-lucide name="arrow-up-right" [size]="18"></i-lucide>Open on the web
          </button>
          <button type="button" class="manila-btn manila-btn--soft manila-btn--block" (click)="ask()">
            <img src="assets/brand/mani.svg" alt="" class="web-tool-mani" />Ask Mani
          </button>
        </div>
      </div>
    </ion-content>
  `,
  styles: [
    `
      /* Placeholder actions only exist on this screen (not a shared pattern yet). */
      .web-tool-actions {
        display: flex;
        flex-direction: column;
        gap: var(--space-2);
        width: 100%;
        max-width: 18rem;
        margin-top: var(--space-4);
      }
      .web-tool-mani {
        width: var(--size-icon-in-tile);
        height: var(--size-icon-in-tile);
      }
    `,
  ],
})
export class WebToolPage {
  private readonly overlays = inject(OverlaysService);
  readonly tool = TOOLS.find((t) => t.key === inject(ActivatedRoute).snapshot.paramMap.get('key'));

  openWeb(): void {
    void Browser.open({ url: `${WEB_APP_URL}${this.tool?.webPath ?? ''}` });
  }

  ask(): void {
    void this.overlays.openMani(this.tool?.label ?? 'Mobile app');
  }
}
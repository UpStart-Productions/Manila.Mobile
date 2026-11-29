import { Component, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { IonContent } from '@ionic/angular/standalone';
import { Browser } from '@capacitor/browser';
import { LucideAngularModule } from 'lucide-angular';
import { DetailHeaderComponent } from '../../shared/detail-header.component';
import { OverlaysService } from '../../core/overlays.service';
import { TOOLS } from '../../core/tools';
import { WEB_APP_URL } from '../../core/record-links';

/** A More-grid tool that isn't built for the phone yet: say so, and offer the web or Mani. */
@Component({
  selector: 'app-web-tool',
  imports: [LucideAngularModule, DetailHeaderComponent, IonContent],
  template: `
    <app-detail-header backHref="/tabs/more" [title]="tool?.label"></app-detail-header>
    <ion-content class="manila-list-content">
      <div class="manila-state">
        <div class="manila-state-icon"><i-lucide [name]="tool?.icon ?? 'info'" [size]="26"></i-lucide></div>
        <h2>Coming to the app</h2>
        <p>{{ tool?.blurb }} For now, open it in Manila on the web, or ask Mani.</p>
        <button type="button" class="btn primary" (click)="openWeb()"><i-lucide name="arrow-up-right" [size]="18"></i-lucide>Open on the web</button>
        <button type="button" class="btn" (click)="ask()"><img src="assets/brand/mani.svg" alt="" />Ask Mani about {{ tool?.label?.toLowerCase() }}</button>
      </div>
    </ion-content>
  `,
  styles: [
    `
      .btn {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 0.5rem;
        width: 100%;
        max-width: 18rem;
        min-height: 3rem;
        margin-top: 0.75rem;
        border: 1px solid #cfdde8;
        border-radius: 0.875rem;
        background: #ffffff;
        color: var(--manila-navy);
        font: inherit;
        font-weight: 600;
      }
      .btn.primary {
        margin-top: 1.25rem;
        border: 0;
        background: var(--manila-ocean);
        color: #ffffff;
      }
      .btn img {
        width: 1.75rem;
        height: 1.75rem;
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

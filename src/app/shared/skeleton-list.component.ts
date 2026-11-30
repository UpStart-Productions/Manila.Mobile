import { Component, Input } from '@angular/core';
import { IonSkeletonText } from '@ionic/angular/standalone';

/** Loading placeholder for a card of rows. One component instead of hand-built skeletons per screen. */
@Component({
  selector: 'app-skeleton-list',
  imports: [IonSkeletonText],
  template: `
    <div class="manila-card" aria-busy="true" aria-label="Loading">
      @for (r of rowsArray; track r) {
        <div class="manila-skeleton-row">
          @if (lead !== 'none') {
            <ion-skeleton-text [animated]="true" class="lead" [class.round]="lead === 'circle'"></ion-skeleton-text>
          }
          <div class="lines">
            <ion-skeleton-text [animated]="true" class="line-1"></ion-skeleton-text>
            @if (twoLines) {
              <ion-skeleton-text [animated]="true" class="line-2"></ion-skeleton-text>
            }
          </div>
        </div>
      }
    </div>
  `,
  styles: [
    `
      .lead {
        flex: 0 0 auto;
        width: var(--size-tile);
        height: var(--size-tile);
        border-radius: var(--radius-md);
      }
      .lead.round {
        width: 1.5rem;
        height: 1.5rem;
        border-radius: 50%;
      }
      .lines {
        flex: 1;
      }
      .line-1 {
        width: 65%;
      }
      .line-2 {
        width: 35%;
      }
    `,
  ],
})
export class SkeletonListComponent {
  @Input() rows = 4;
  /** What sits at the start of each row. */
  @Input() lead: 'tile' | 'circle' | 'none' = 'tile';
  @Input() twoLines = true;

  get rowsArray(): number[] {
    return Array.from({ length: this.rows }, (_, i) => i);
  }
}

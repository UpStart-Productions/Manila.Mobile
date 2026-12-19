import { Component, EventEmitter, Input, Output, inject } from '@angular/core';
import { Router } from '@angular/router';
import { Browser } from '@capacitor/browser';
import { IonItem, IonLabel, IonSpinner, ModalController } from '@ionic/angular/standalone';
import { LucideAngularModule } from 'lucide-angular';
import { resolveAssetUrl } from '../../core/asset-url.util';
import { WEB_APP_URL } from '../../core/record-links';
import { initials, personColor } from '../../shared/initials';
import { bottomSheet } from '../../shared/sheets/bottom-sheet';
import type { MyWeekBadgeTone, MyWeekNav, MyWeekRow } from './my-week.types';

@Component({
  selector: 'app-my-week-row',
  imports: [IonItem, IonLabel, IonSpinner, LucideAngularModule],
  template: `
    <ion-item lines="full" [button]="!!row.nav || !!row.action" [detail]="false" (click)="onOpen()">
      @if (row.person; as p) {
        <span slot="start" class="manila-avatar manila-avatar--sm" [class]="p.avatarUrl ? '' : color(p.id || p.name)">
          @if (p.avatarUrl) {
            <img [src]="asset(p.avatarUrl)" alt="" />
          } @else {
            {{ initials(p.name) }}
          }
        </span>
      } @else {
        <i-lucide slot="start" [name]="row.icon" [size]="20" [strokeWidth]="1.5"></i-lucide>
      }
      <ion-label>
        <p class="manila-row__title">{{ row.title }}</p>
        @if (row.subtitle) {
          <p class="manila-row__sub">{{ row.subtitle }}</p>
        }
      </ion-label>
      <div slot="end" class="my-week-row__end">
        @if (row.isNew) {
          <span class="manila-chip manila-chip--status manila-chip--outline">New</span>
        }
        @if (row.badge; as b) {
          <span class="manila-chip manila-chip--status" [class]="chipClass(b.tone)">{{ b.label }}</span>
        }
        @if (row.action) {
          <button type="button" class="manila-btn manila-btn--soft manila-btn--pill" (click)="onAction($event)">{{ row.action.label }}</button>
        }
        @if (row.done) {
          <button
            type="button"
            class="manila-icon-btn manila-icon-btn--outline"
            [disabled]="busy"
            [attr.aria-label]="'Mark done: ' + row.title"
            (click)="onDone($event)"
          >
            @if (busy) {
              <ion-spinner name="crescent"></ion-spinner>
            } @else {
              <i-lucide name="circle-check-big" [size]="20"></i-lucide>
            }
          </button>
        }
      </div>
    </ion-item>
  `,
  styles: [
    `
      /* End column: badges, action, and check without crowding the title. */
      .my-week-row__end {
        display: flex;
        flex-shrink: 0;
        align-items: center;
        gap: var(--space-2);
        max-width: 55%;
      }
    `,
  ],
})
export class MyWeekRowComponent {
  @Input({ required: true }) row!: MyWeekRow;
  @Input() busy = false;
  @Output() done = new EventEmitter<MyWeekRow>();

  private readonly router = inject(Router);
  private readonly modals = inject(ModalController);

  readonly initials = initials;
  readonly color = personColor;
  asset(url: string): string | null {
    return resolveAssetUrl(url);
  }

  chipClass(tone: MyWeekBadgeTone): string {
    switch (tone) {
      case 'danger':
        return 'manila-chip--alert';
      case 'warn':
        return 'manila-chip--warn';
      case 'success':
        return 'manila-chip--success';
      case 'secondary':
        return 'manila-chip--muted';
      default:
        return 'manila-chip--outline';
    }
  }

  onOpen(): void {
    if (this.row.action) return;
    void this.go(this.row.nav);
  }

  onAction(event: Event): void {
    event.stopPropagation();
    void this.go(this.row.action!.nav);
  }

  onDone(event: Event): void {
    event.stopPropagation();
    this.done.emit(this.row);
  }

  private async go(nav: MyWeekNav | null | undefined): Promise<void> {
    if (!nav) return;
    if (nav.kind === 'route') {
      await this.router.navigate(nav.path);
      return;
    }
    if (nav.kind === 'pipeline') {
      const { PipelineCardSheet } = await import('./pipeline-card.sheet');
      const modal = await this.modals.create({
        component: PipelineCardSheet,
        componentProps: { leadId: nav.leadId },
        ...bottomSheet({ height: 0.5 }),
      });
      await modal.present();
      return;
    }
    const q = nav.query
      ? '?' +
        Object.entries(nav.query)
          .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
          .join('&')
      : '';
    await Browser.open({ url: `${WEB_APP_URL}${nav.path}${q}` });
  }
}
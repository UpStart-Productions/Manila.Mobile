import { Component, Input, inject } from '@angular/core';
import { IonButton, IonButtons, IonContent, IonHeader, IonTitle, IonToolbar, ModalController } from '@ionic/angular/standalone';
import { LucideAngularModule } from 'lucide-angular';
import { DynamicLucideComponent } from '../dynamic-lucide.component';
import { initials, personColor } from '../initials';
import { resolveAssetUrl } from '../../core/asset-url.util';

/** One choice in a picker. */
export interface PickOption {
  id: string;
  label: string;
  /** Grey second line (a person's email, a project's account). */
  sub?: string | null;
  /** Trailing column in the picker row (e.g. a person's workspace role, right-aligned). */
  sub2?: string | null;
  /** People: show an avatar (photo, or coloured initials). */
  person?: boolean;
  avatarUrl?: string | null;
  /** Small coloured dot (a project's colour). */
  color?: string | null;
  /** Small yellow tag after the name ("Guest"). */
  tag?: string | null;
  /** Lucide icon in the row lead (expense categories, etc.) — plain, not a square tile. */
  icon?: string | null;
}

export interface PickerOptions {
  title: string;
  options: PickOption[];
  selectedId?: string | null;
  /** Header link to clear the selection ("Unassign", "No section"); shown only when something is selected. */
  none?: { label: string; icon?: string };
}

/** Asana-style picker sheet. Open it with PickerService.pick, not directly. */
@Component({
  selector: 'app-picker-sheet',
  imports: [LucideAngularModule, DynamicLucideComponent, IonHeader, IonToolbar, IonButtons, IonButton, IonTitle, IonContent],
  template: `
    <ion-header class="manila-surface">
      <ion-toolbar>
        <ion-buttons slot="start">
          <ion-button (click)="close()" aria-label="Close"><i-lucide name="x" [size]="24"></i-lucide></ion-button>
        </ion-buttons>
        <ion-title>{{ options.title }}</ion-title>
        @if (clearLabel(); as label) {
          <ion-buttons slot="end">
            <ion-button fill="clear" class="manila-picker-clear" (click)="choose(null)">{{ label }}</ion-button>
          </ion-buttons>
        }
      </ion-toolbar>
    </ion-header>
    <ion-content class="manila-surface">
      @for (o of options.options; track o.id) {
        <button type="button" class="manila-row picker-row" (click)="choose(o.id)">
          @if (o.person) {
            <span class="manila-avatar" [class]="o.avatarUrl ? '' : color(o)">
              @if (o.avatarUrl) { <img [src]="asset(o.avatarUrl)" alt="" /> } @else { {{ initials(o.label) }} }
            </span>
          } @else if (o.icon) {
            <span class="manila-row-lead-icon" aria-hidden="true"><app-dynamic-lucide [name]="o.icon" [size]="18" /></span>
          } @else if (o.color !== undefined) {
            <span class="manila-dot" [style.background]="o.color || null"></span>
          }
          <span class="manila-row__text">
            <span class="t-body t-ellipsis">{{ o.label }}@if (o.tag) { <span class="manila-chip manila-chip--warn picker-row__tag">{{ o.tag }}</span> }</span>
            @if (o.sub) { <span class="manila-row__sub">{{ o.sub }}</span> }
          </span>
          @if (o.sub2) { <span class="manila-chip manila-chip--outline picker-row__trail">{{ o.sub2 }}</span> }
          @if (o.id === options.selectedId) { <i-lucide name="check" [size]="20" class="t-accent"></i-lucide> }
        </button>
      }
    </ion-content>
  `,
  styles: [
    `
      /* Rows run edge to edge in the sheet without dividers, like Asana's. */
      .picker-row {
        border-bottom: 0;
        padding-left: var(--space-5);
        padding-right: var(--space-4);
      }

      .picker-row__tag {
        margin-left: var(--space-2);
      }

      .picker-row__trail {
        flex: 0 0 auto;
        margin-left: auto;
        max-width: 45%;
        min-width: 0;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
    `,
  ],
})
export class PickerSheetComponent {
  @Input({ required: true }) options!: PickerOptions;

  private readonly modal = inject(ModalController);
  readonly initials = initials;
  readonly asset = resolveAssetUrl;

  color(o: PickOption): string {
    return personColor(o.label);
  }

  /** Toolbar clear action when a `none` label is set and something is selected. */
  clearLabel(): string | null {
    const n = this.options?.none;
    if (!n?.label || !this.options.selectedId) return null;
    return n.label;
  }

  choose(id: string | null): void {
    void this.modal.dismiss({ id }, 'select');
  }

  close(): void {
    void this.modal.dismiss(null, 'cancel');
  }
}
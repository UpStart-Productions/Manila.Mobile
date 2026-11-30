import { Component, Input, computed, inject, signal } from '@angular/core';
import { IonButton, IonButtons, IonContent, IonHeader, IonSearchbar, IonTitle, IonToolbar, ModalController } from '@ionic/angular/standalone';
import { LucideAngularModule } from 'lucide-angular';
import { initials, personColor } from '../initials';
import { resolveAssetUrl } from '../../core/asset-url.util';

/** One choice in a picker. */
export interface PickOption {
  id: string;
  label: string;
  /** Grey second line (a person's email, a project's account). */
  sub?: string | null;
  /** People: show an avatar (photo, or coloured initials). */
  person?: boolean;
  avatarUrl?: string | null;
  /** Small coloured dot (a project's colour). */
  color?: string | null;
  /** Small yellow tag after the name ("Guest"). */
  tag?: string | null;
}

export interface PickerOptions {
  title: string;
  options: PickOption[];
  selectedId?: string | null;
  /** A "nothing" choice above the list ("No assignee", "No section"). */
  none?: { label: string; icon?: string };
  /** Defaults to on when there are more than 7 options. */
  search?: boolean;
  searchPlaceholder?: string;
}

/** Asana-style picker sheet. Open it with PickerService.pick, not directly. */
@Component({
  selector: 'app-picker-sheet',
  imports: [LucideAngularModule, IonHeader, IonToolbar, IonButtons, IonButton, IonTitle, IonContent, IonSearchbar],
  template: `
    <ion-header class="manila-surface">
      <ion-toolbar>
        <ion-buttons slot="start">
          <ion-button (click)="close()" aria-label="Close"><i-lucide name="x" [size]="24"></i-lucide></ion-button>
        </ion-buttons>
        <ion-title>{{ options.title }}</ion-title>
      </ion-toolbar>
    </ion-header>
    <ion-content class="manila-surface">
      @if (options.none; as n) {
        <button type="button" class="manila-picker-none" [class.is-selected]="!options.selectedId" (click)="choose(null)">
          <span class="manila-avatar manila-avatar--lg manila-avatar--empty"><i-lucide [name]="n.icon ?? 'user-round'" [size]="24"></i-lucide></span>
          {{ n.label }}
        </button>
      }
      @if (showSearch) {
        <ion-searchbar [placeholder]="options.searchPlaceholder ?? 'Search'" [debounce]="0" (ionInput)="query.set($any($event).detail.value ?? '')"></ion-searchbar>
      }
      @for (o of shown(); track o.id) {
        <button type="button" class="manila-row picker-row" (click)="choose(o.id)">
          @if (o.person) {
            <span class="manila-avatar" [class]="o.avatarUrl ? '' : color(o)">
              @if (o.avatarUrl) { <img [src]="asset(o.avatarUrl)" alt="" /> } @else { {{ initials(o.label) }} }
            </span>
          } @else if (o.color !== undefined) {
            <span class="manila-dot" [style.background]="o.color || null"></span>
          }
          <span class="manila-row__text">
            <span class="t-body t-ellipsis">{{ o.label }}@if (o.tag) { <span class="manila-chip manila-chip--warn">{{ o.tag }}</span> }</span>
            @if (o.sub) { <span class="manila-row__sub">{{ o.sub }}</span> }
          </span>
          @if (o.id === options.selectedId) { <i-lucide name="check" [size]="20" class="t-accent"></i-lucide> }
        </button>
      } @empty {
        <p class="manila-note t-center">Nothing matches "{{ query() }}".</p>
      }
    </ion-content>
  `,
  styles: [
    `
      /* Rows run edge to edge in the sheet without dividers, like Asana's. */
      .picker-row {
        border-bottom: 0;
        padding-left: var(--space-5);
      }
    `,
  ],
})
export class PickerSheetComponent {
  @Input({ required: true }) options!: PickerOptions;

  private readonly modal = inject(ModalController);
  readonly query = signal('');
  readonly initials = initials;
  readonly asset = resolveAssetUrl;

  get showSearch(): boolean {
    return this.options.search ?? this.options.options.length > 7;
  }

  readonly shown = computed(() => {
    const q = this.query().trim().toLowerCase();
    const all = this.options.options;
    return q ? all.filter((o) => `${o.label} ${o.sub ?? ''}`.toLowerCase().includes(q)) : all;
  });

  color(o: PickOption): string {
    return personColor(o.label);
  }

  choose(id: string | null): void {
    void this.modal.dismiss({ id }, 'select');
  }

  close(): void {
    void this.modal.dismiss(null, 'cancel');
  }
}

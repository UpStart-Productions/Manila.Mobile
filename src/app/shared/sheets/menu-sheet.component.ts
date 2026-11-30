import { Component, Input, inject } from '@angular/core';
import { IonToggle, ModalController } from '@ionic/angular/standalone';
import { LucideAngularModule } from 'lucide-angular';

/** One row in a ••• menu or settings sheet. */
export interface MenuItem {
  label: string;
  /** Tapping the row closes the sheet, then runs this. */
  handler?: () => void | Promise<void>;
  role?: 'destructive';
  /** Lucide icon name. */
  icon?: string;
  /** Rows with the same group sit together; a divider (or, in a settings sheet, a label) starts each group. */
  group?: string;
  /** Shows a switch instead of closing; called with the new value. */
  toggle?: { value: boolean; change: (on: boolean) => void };
  /** Blue count bubble on the right. */
  badge?: number | string;
  /** Grey value on the right ("Custom sections"). */
  value?: string;
  /** The current choice: a check on the right. */
  selected?: boolean;
  /** Show an arrow on the right (opens something else). */
  chevron?: boolean;
}

export interface MenuSheetOptions {
  /** Centred title; plain ••• menus leave it out. */
  title?: string;
  subtitle?: string;
  /** Text action on the right of the title ("Reset"). */
  action?: { label: string; handler: () => void };
  /** Show each group's name as a small grey label (settings sheets) instead of a divider. */
  groupLabels?: boolean;
}

/** Asana-style bottom sheet menu. Open it with OverlaysService.openMenu, not directly. */
@Component({
  selector: 'app-menu-sheet',
  imports: [LucideAngularModule, IonToggle],
  template: `
    <div class="sheet-body">
      @if (options.title) {
        <div class="manila-sheet-head">
          <div class="t-heading">{{ options.title }}</div>
          @if (options.subtitle) {
            <div class="manila-sheet-head__sub">{{ options.subtitle }}</div>
          }
          @if (options.action; as a) {
            <button type="button" class="manila-btn manila-btn--text manila-sheet-head__action" (click)="a.handler()">{{ a.label }}</button>
          }
        </div>
      }
      @for (g of groups; track $index; let first = $first) {
        @if (options.groupLabels && g.name) {
          <div class="manila-menu-label">{{ g.name }}</div>
        } @else if (!first) {
          <div class="manila-menu-divider"></div>
        }
        @for (item of g.items; track item.label) {
          @if (item.toggle; as tg) {
            <label class="manila-menu-row">
              @if (item.icon) { <i-lucide [name]="item.icon" [size]="22" [strokeWidth]="1.75"></i-lucide> }
              <span class="manila-menu-row__label">{{ item.label }}</span>
              <ion-toggle [checked]="tg.value" (ionChange)="tg.change($any($event).detail.checked)" [attr.aria-label]="item.label"></ion-toggle>
            </label>
          } @else {
            <button type="button" class="manila-menu-row" [class.is-destructive]="item.role === 'destructive'" (click)="run(item)">
              @if (item.icon) { <i-lucide [name]="item.icon" [size]="22" [strokeWidth]="1.75"></i-lucide> }
              <span class="manila-menu-row__label">{{ item.label }}</span>
              @if (item.value) { <span class="manila-menu-row__value">{{ item.value }}</span> }
              @if (item.badge !== undefined && item.badge !== 0) { <span class="manila-count-dot">{{ item.badge }}</span> }
              @if (item.selected) { <i-lucide name="check" [size]="20" class="t-accent"></i-lucide> }
              @if (item.chevron) { <i-lucide name="chevron-right" [size]="20"></i-lucide> }
            </button>
          }
        }
      }
    </div>
  `,
  styles: [
    `
      .sheet-body {
        padding: var(--space-4) 0 calc(var(--space-4) + var(--ion-safe-area-bottom, 0px));
      }
    `,
  ],
})
export class MenuSheetComponent {
  @Input() items: MenuItem[] = [];
  @Input() options: MenuSheetOptions = {};

  private readonly modal = inject(ModalController);

  get groups(): { name: string; items: MenuItem[] }[] {
    const out: { name: string; items: MenuItem[] }[] = [];
    for (const item of this.items) {
      const name = item.group ?? '';
      const last = out[out.length - 1];
      if (last && last.name === name) last.items.push(item);
      else out.push({ name, items: [item] });
    }
    return out;
  }

  async run(item: MenuItem): Promise<void> {
    await this.modal.dismiss(null, 'select');
    await item.handler?.();
  }
}

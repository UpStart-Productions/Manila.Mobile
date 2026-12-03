import { Component, Input, OnChanges, inject, signal } from '@angular/core';
import { FALLBACK_LUCIDE_ICON, LucideSpriteRegistryService, normalizeLucideIconName } from './lucide-registry';

/**
 * A project's marker, matching Manila on the web: its own Lucide icon in white on a rounded square
 * in the project's colour. Projects without an icon get a folder (still via lucide-angular in tab chrome).
 */
@Component({
  selector: 'app-project-icon',
  host: {
    class: 'manila-project-icon',
    '[style.background]': 'color || null',
    '[style.--manila-lucide-size.px]': 'size',
  },
  template: `
    @if (ready()) {
      @if (iconName()) {
        <svg class="manila-lucide-sprite-icon" [attr.width]="size" [attr.height]="size" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <use [attr.href]="'#' + iconName()"></use>
        </svg>
      } @else {
        <svg class="manila-lucide-sprite-icon" [attr.width]="size" [attr.height]="size" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <use href="#folder-open"></use>
        </svg>
      }
    }
  `,
})
export class ProjectIconComponent implements OnChanges {
  @Input() icon?: string | null;
  @Input() color?: string | null;
  @Input() size = 20;

  private readonly registry = inject(LucideSpriteRegistryService);

  readonly ready = signal(false);
  readonly iconName = signal<string | null>(null);

  constructor() {
    void this.registry.ensureSpriteLoaded().then(() => this.ready.set(true));
  }

  ngOnChanges(): void {
    const name = this.icon?.trim();
    this.iconName.set(name ? normalizeLucideIconName(name) : null);
  }
}
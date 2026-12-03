import { Component, Input, OnChanges, computed, inject, signal } from '@angular/core';
import { LucideAngularModule, LucideIconData } from 'lucide-angular';
import {
  FALLBACK_LUCIDE_ICON,
  LucideSpriteRegistryService,
  normalizeLucideIconName,
  resolveBundledLucideIcon,
} from './lucide-registry';

/**
 * Lucide by API name: bundled lucide-angular when available, else the full lucide-static sprite (Platform set).
 */
@Component({
  selector: 'app-dynamic-lucide',
  host: { class: 'manila-dynamic-lucide' },
  imports: [LucideAngularModule],
  template: `
    @if (spriteReady() && show()) {
      <svg
        class="manila-lucide-sprite-icon"
        [attr.width]="size"
        [attr.height]="size"
        viewBox="0 0 24 24"
        [attr.aria-hidden]="decorative ? true : null"
        focusable="false"
      >
        <use [attr.href]="fragment()"></use>
      </svg>
    } @else if (bundled(); as d) {
      <i-lucide [img]="d" [size]="size" [strokeWidth]="strokeWidth" [attr.aria-hidden]="decorative ? true : null"></i-lucide>
    }
  `,
})
export class DynamicLucideComponent implements OnChanges {
  @Input() name?: string | null;
  @Input() size = 18;
  @Input() strokeWidth = 2;
  @Input() decorative = true;

  private readonly registry = inject(LucideSpriteRegistryService);

  readonly spriteReady = signal(false);
  readonly bundled = signal<LucideIconData | null>(null);
  readonly iconName = signal<string | null>(null);

  readonly show = computed(() => !!this.iconName()?.trim());
  readonly fragment = computed(() => `#${this.iconName() ?? FALLBACK_LUCIDE_ICON}`);

  constructor() {
    void this.registry.ensureSpriteLoaded().then(() => this.spriteReady.set(true));
  }

  ngOnChanges(): void {
    const raw = this.name?.trim();
    if (!raw) {
      this.iconName.set(null);
      this.bundled.set(null);
      return;
    }
    const normalized = normalizeLucideIconName(raw);
    this.iconName.set(normalized);
    this.bundled.set(null);
    void resolveBundledLucideIcon(raw).then((d) => {
      if (this.name?.trim() && normalizeLucideIconName(this.name) === normalized) {
        this.bundled.set(d);
      }
    });
  }
}
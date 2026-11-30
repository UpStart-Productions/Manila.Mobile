import { Component, Input, OnChanges, signal } from '@angular/core';
import { LucideAngularModule, LucideIconData } from 'lucide-angular';

type IconMap = Record<string, LucideIconData>;
let allIcons: Promise<IconMap> | null = null;

/** Every Lucide icon, loaded once on first use in its own chunk (projects can use any icon name). */
function loadIcons(): Promise<IconMap> {
  allIcons ??= import('lucide-angular/src/icons').then((m) => m.icons as unknown as IconMap);
  return allIcons;
}

/** "hand-helping" -> "HandHelping" (how lucide-angular keys its icons). */
function pascal(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .split('-')
    .map((p) => (p ? p[0].toUpperCase() + p.slice(1) : ''))
    .join('');
}

/**
 * A project's marker, matching Manila on the web: its own Lucide icon in white on a rounded square
 * in the project's colour. Projects without an icon get a folder.
 */
@Component({
  selector: 'app-project-icon',
  imports: [LucideAngularModule],
  host: { class: 'manila-project-icon', '[style.background]': 'color || null' },
  template: `
    @if (data(); as d) {
      <i-lucide [img]="d" [size]="size" [strokeWidth]="2"></i-lucide>
    } @else {
      <i-lucide name="folder-open" [size]="size" [strokeWidth]="2"></i-lucide>
    }
  `,
})
export class ProjectIconComponent implements OnChanges {
  @Input() icon?: string | null;
  @Input() color?: string | null;
  @Input() size = 20;

  readonly data = signal<LucideIconData | null>(null);

  ngOnChanges(): void {
    const name = this.icon;
    if (!name) {
      this.data.set(null);
      return;
    }
    void loadIcons().then((icons) => this.data.set(icons[pascal(name)] ?? null));
  }
}

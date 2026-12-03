import type { LucideIconData } from 'lucide-angular';

import { normalizeLucideIconName } from './lucide-icon-name';

export { FALLBACK_LUCIDE_ICON, normalizeLucideIconName } from './lucide-icon-name';
export { LucideSpriteRegistryService } from './lucide-sprite-registry.service';

type IconMap = Record<string, LucideIconData>;
let bundledIcons: Promise<IconMap> | null = null;

/** Stock lucide-angular icons (instant render while the full sprite loads). */
export function loadBundledLucideIcons(): Promise<IconMap> {
  bundledIcons ??= import('lucide-angular/src/icons').then((m) => m.icons as unknown as IconMap);
  return bundledIcons;
}

export function pascalLucideName(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .split('-')
    .map((p) => (p ? p[0].toUpperCase() + p.slice(1) : ''))
    .join('');
}

export async function resolveBundledLucideIcon(icon: string | null | undefined): Promise<LucideIconData | null> {
  const raw = icon?.trim();
  if (!raw) return null;
  const key = normalizeLucideIconName(raw);
  const icons = await loadBundledLucideIcons();
  return icons[pascalLucideName(key)] ?? null;
}
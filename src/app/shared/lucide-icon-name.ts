/** Match Manila.Platform libs/lucide-icons lucide-icon-name.ts */
export const FALLBACK_LUCIDE_ICON = 'circle-dashed';

export function normalizeLucideIconName(name: string | null | undefined): string {
  const raw = name?.trim();
  if (!raw) return FALLBACK_LUCIDE_ICON;
  return raw.replace(/_/g, '-').replace(/([a-z\d])([A-Z])/g, '$1-$2').toLowerCase().replace(/[^a-z0-9-]/g, '') || FALLBACK_LUCIDE_ICON;
}
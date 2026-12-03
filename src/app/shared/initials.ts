/** Up to two initials for a name ("Acme Corp" -> "AC"). */
export function initials(name: string | null | undefined): string {
  const words = (name ?? '').trim().split(/\s+/).filter(Boolean);
  if (!words.length) return '?';
  const first = words[0][0] ?? '';
  const second = words.length > 1 ? words[words.length - 1][0] : words[0][1] ?? '';
  return (first + second).toUpperCase();
}


export function apiErrorMessage(err: unknown, what: string): string {
  const status = (err as { status?: number } | null)?.status;
  if (status === 0) return `You appear to be offline, so we could not load ${what}.`;
  if (status === 403) return `Your role does not have access to ${what}.`;
  return `We could not load ${what}. Pull down to try again.`;
}

/**
 * A stable avatar colour class (1–6) for a person. Same hash and palette as the web app (avatarPalette in the admin's
 * tm-format.util.ts), so pass the person's id when there is one and they get the same colour in both.
 */
export function personColor(key: string | null | undefined): string {
  const k = key ?? '';
  let hash = 0;
  for (let i = 0; i < k.length; i += 1) hash = (hash + k.charCodeAt(i) * (i + 1)) % 6;
  return `manila-avatar--c${hash + 1}`;
}

/** Light version of a project colour for the header band (mixed with white). */
export function bandColor(color: string | null | undefined): string | null {
  return color ? `color-mix(in srgb, ${color} 40%, var(--manila-card))` : null;
}

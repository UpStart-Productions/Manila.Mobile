/** Up to two initials for a name ("Acme Corp" -> "AC"). */
export function initials(name: string | null | undefined): string {
  const words = (name ?? '').trim().split(/\s+/).filter(Boolean);
  if (!words.length) return '?';
  const first = words[0][0] ?? '';
  const second = words.length > 1 ? words[words.length - 1][0] : words[0][1] ?? '';
  return (first + second).toUpperCase();
}

/** A soft tile color for a project from its own color, or a palette default. */
export function tileStyle(color: string | null | undefined): Record<string, string> {
  if (!color || !/^#([0-9a-f]{6})$/i.test(color)) return {};
  const r = parseInt(color.slice(1, 3), 16);
  const g = parseInt(color.slice(3, 5), 16);
  const b = parseInt(color.slice(5, 7), 16);
  return { background: `rgba(${r}, ${g}, ${b}, 0.14)`, color };
}

export function apiErrorMessage(err: unknown, what: string): string {
  const status = (err as { status?: number } | null)?.status;
  if (status === 0) return `You appear to be offline, so we could not load ${what}.`;
  if (status === 403) return `Your role does not have access to ${what}.`;
  return `We could not load ${what}. Pull down to try again.`;
}

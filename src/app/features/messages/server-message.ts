/** The API's reason (Nest sends { message: string | string[] }), so a failure says why. */
export function serverMessage(err: unknown): string | null {
  const m = (err as { error?: { message?: string | string[] } })?.error?.message;
  if (Array.isArray(m)) return m.join(' ');
  return typeof m === 'string' && m.trim() ? m : null;
}

/** Quill HTML or plain text with line breaks for read-only display (same source as admin). */
export function guideBodyHtml(body: string | null | undefined): string {
  const raw = body?.trim() ?? '';
  if (!raw) return '';
  if (raw.includes('<')) return raw;
  return raw.replace(/\n/g, '<br>');
}

export function guideHasBody(body: string | null | undefined): boolean {
  const raw = body?.trim() ?? '';
  if (!raw) return false;
  if (raw.includes('<')) {
    const text = raw.replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').trim();
    return text.length > 0;
  }
  return true;
}
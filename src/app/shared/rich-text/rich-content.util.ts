import { htmlToText } from '../../core/tasks.service';

const HTML_TAG = /<\/?[a-z][^>]*>/i;

/** Quill / web editor HTML (not plain text with accidental &lt;). */
export function isRichHtml(value: string | null | undefined): boolean {
  return HTML_TAG.test(value?.trim() ?? '');
}

/** HTML for [innerHTML] + `.t-rich`; plain text becomes lines with `<br>`. */
export function richContentHtml(value: string | null | undefined): string {
  const raw = value?.trim() ?? '';
  if (!raw) return '';
  if (isRichHtml(raw)) return raw;
  return raw.replace(/\n/g, '<br>');
}

export function hasRichContent(value: string | null | undefined): boolean {
  const raw = value?.trim() ?? '';
  if (!raw) return false;
  if (isRichHtml(raw)) {
    return raw.replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').trim().length > 0;
  }
  return true;
}

/** One-line or list previews: no HTML tags. */
export function richContentPlain(value: string | null | undefined): string {
  if (!value?.trim()) return '';
  return isRichHtml(value) ? htmlToText(value) : value.trim();
}
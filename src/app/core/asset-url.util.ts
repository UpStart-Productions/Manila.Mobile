import { environment } from '../../environments/environment';

/**
 * Display size of a stored photo (the API makes and keeps the copy on first request).
 * - `sm`: 128px square for avatars and tiny previews.
 * - `md`: 1024px for photos shown on a page.
 * Leave it off for the full-screen viewer and downloads.
 */
export type AssetSize = 'sm' | 'md';

/** API responses return asset paths like `/api/uploads/expenses/...` — already
 * rooted at `/api`, so resolve against the API origin (not apiBaseUrl, which
 * already includes `/api`) to avoid doubling the prefix. Public, no auth
 * needed (matches the API's uploads controller). */
export function resolveAssetUrl(path: string | null | undefined, size?: AssetSize): string | null {
  if (!path) return null;
  const url = /^https?:\/\//i.test(path) ? path : `${environment.apiBaseUrl.replace(/\/api\/?$/, '')}${path}`;
  return size ? withAssetSize(url, size) : url;
}

/** Only our stored still photos have sizes; other URLs (OwnerRez, PDFs, GIFs) are unchanged. */
function withAssetSize(url: string, size: AssetSize): string {
  if (!url.includes('/api/uploads/')) return url;
  const [path, query] = url.split('?', 2);
  if (!/\.(jpe?g|png|webp)$/i.test(path)) return url;
  if (query && /(^|&)size=/.test(query)) return url;
  return `${url}${query ? '&' : '?'}size=${size}`;
}

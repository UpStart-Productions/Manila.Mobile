import { Router } from '@angular/router';

/** Leave a drill-in screen without popping unrelated history (e.g. an old Projects visit). */
export function leaveDrillIn(router: Router, url: string): Promise<boolean> {
  return router.navigateByUrl(url, { replaceUrl: true });
}

/** Only allow in-app tab paths as a back target (blocks open redirects). */
export function safeInAppReturn(raw: string | null | undefined): string | null {
  if (!raw?.startsWith('/tabs/') || raw.includes('://')) return null;
  return raw;
}

/** Re-attach a `returnTo` query param when stepping back through a drill-in chain. */
export function withReturnTo(path: string, returnTo: string | null): string {
  if (!returnTo) return path;
  const joiner = path.includes('?') ? '&' : '?';
  return `${path}${joiner}returnTo=${encodeURIComponent(returnTo)}`;
}

/** Tab bar: always open that tab’s root and drop any drill-in on the current history entry. */
export function openTabRoot(router: Router, tabId: string): Promise<boolean> {
  return router.navigateByUrl(`/tabs/${tabId}`, { replaceUrl: true });
}
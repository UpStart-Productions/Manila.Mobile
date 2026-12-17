import { Router } from '@angular/router';
import { NavHistoryService } from './nav-history.service';

/**
 * Leave a drill-in screen: back to the screen the person came from (see NavHistoryService), or to `url` (the
 * screen's usual parent) when there is none, e.g. it was opened from a notification.
 */
export function leaveDrillIn(router: Router, url: string): Promise<boolean> {
  const history = NavHistoryService.current();
  return history ? history.back(url) : router.navigateByUrl(url, { replaceUrl: true });
}

/** After deleting a record: back past its screens (paths starting with `skipPrefix`), else to `url`. */
export function leaveDeleted(router: Router, skipPrefix: string, url: string): Promise<boolean> {
  const history = NavHistoryService.current();
  return history ? history.backPast(skipPrefix, url) : router.navigateByUrl(url, { replaceUrl: true });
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
  const history = NavHistoryService.current();
  return history ? history.openRoot(`/tabs/${tabId}`) : router.navigateByUrl(`/tabs/${tabId}`, { replaceUrl: true });
}
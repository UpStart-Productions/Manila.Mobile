import { inject } from '@angular/core';
import { CanActivateChildFn, Router } from '@angular/router';
import { AuthService } from './auth.service';
import type { CurrentUser } from './models';

/**
 * Which app a person gets in the current workspace. Decided here, and only here, from their role in that
 * workspace (it changes when they switch workspaces). Screens never check "is this person crew?" themselves:
 * they read the shell, and the guard below keeps each shell to its own routes.
 *
 *  - full: the whole Manila app (Home, Accounts, Tasks, Time, Money, More).
 *  - crew: cleaners, handymen and other field people. Visits, Time, Invoices and Me, plus Messages and Mani. Nothing else.
 */
export type Shell = 'full' | 'crew';

export function shellFor(user: CurrentUser | null | undefined): Shell {
  return user?.roleKey === 'crew' ? 'crew' : 'full';
}

/** Where a signed-in person lands in each shell. */
export const SHELL_HOME: Record<Shell, string> = {
  full: '/tabs/home',
  crew: '/tabs/visits',
};

export function homeUrlFor(user: CurrentUser | null | undefined): string {
  return SHELL_HOME[shellFor(user)];
}

/**
 * The only screens (first segment under /tabs) the crew shell can reach, drill-ins included. A route left off
 * this list can't be opened from a crew login: not by a deep link, an old notification or a search result.
 */
const CREW_ROUTES: readonly string[] = ['visits', 'time', 'invoices', 'expenses', 'me', 'messages'];

export function shellAllows(shell: Shell, firstSegment: string | undefined): boolean {
  if (shell === 'full') return firstSegment !== 'me';
  return !!firstSegment && CREW_ROUTES.includes(firstSegment);
}

/** Keeps each shell to its own screens; anything else goes to that shell's home. */
export const shellGuard: CanActivateChildFn = async (_route, state) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  await auth.ready();
  const user = auth.currentUser();
  const segments = state.url.split('?')[0].split('#')[0].split('/').filter(Boolean);
  if (segments[0] !== 'tabs' || segments.length < 2) return true;
  return shellAllows(shellFor(user), segments[1]) ? true : router.parseUrl(homeUrlFor(user));
};

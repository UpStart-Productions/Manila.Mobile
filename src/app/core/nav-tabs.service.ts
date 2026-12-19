import { Injectable, computed, inject, signal } from '@angular/core';
import { AuthService } from './auth.service';
import { canUseArea } from './models';
import { shellFor, type Shell } from './shell';
import { TOOLS, type ToolDef } from './tools';

/** A nav bar tab. `id` is the route under /tabs. */
export interface TabDef {
  id: string;
  label: string;
  icon: string;
}

/** Each shell's default tabs (core/shell.ts). Crew get only what they need for their services. */
const DEFAULT_TABS: Record<Shell, TabDef[]> = {
  full: [
    { id: 'home', label: 'Home', icon: 'house' },
    { id: 'accounts', label: 'Accounts', icon: 'building-2' },
    { id: 'tasks', label: 'Tasks', icon: 'list-checks' },
    { id: 'time', label: 'Time', icon: 'timer' },
    { id: 'money', label: 'Money', icon: 'wallet' },
    { id: 'more', label: 'More', icon: 'menu' },
  ],
  crew: [
    { id: 'visits', label: 'Services', icon: 'calendar-check' },
    { id: 'time', label: 'Time', icon: 'timer' },
    // Crew's money: invoices to the business and expenses to be paid back (route stays /tabs/invoices).
    { id: 'invoices', label: 'Money', icon: 'wallet' },
    { id: 'me', label: 'Me', icon: 'user-round' },
  ],
};

/** The full shell's first and last tabs (Home, More) never move, so there's always a way home and to More. */
const FULL_DEFAULTS = DEFAULT_TABS.full;
const FIXED_FIRST = FULL_DEFAULTS[0];
const FIXED_LAST = FULL_DEFAULTS[FULL_DEFAULTS.length - 1];
const DEFAULT_MIDDLE = FULL_DEFAULTS.slice(1, -1);

const storageKey = (userId: string) => `manila.navTabs.${userId}`;

/**
 * The nav bar's tabs. In the full app a person can swap the middle tabs for tools from More (long-press a
 * tool). The choice is kept on this phone, per person. Only tools with their own screen can go on the bar.
 */
@Injectable({ providedIn: 'root' })
export class NavTabsService {
  private readonly auth = inject(AuthService);
  /** Bumped on save so the tabs recompute from storage. */
  private readonly version = signal(0);

  /** Tools this person may put on the bar, as tabs. */
  readonly toolTabs = computed<TabDef[]>(() => {
    const user = this.auth.currentUser();
    return TOOLS.filter((t) => canUseArea(user, t.area))
      .map(toolTab)
      .filter((t): t is TabDef => !!t);
  });

  /** The middle tabs (between Home and More) for this person. */
  readonly middle = computed<TabDef[]>(() => {
    this.version();
    const user = this.auth.currentUser();
    const saved = user ? readIds(user.id) : null;
    if (!saved) return DEFAULT_MIDDLE;
    const allowed = new Map([...DEFAULT_MIDDLE, ...this.toolTabs()].map((t) => [t.id, t]));
    const tabs = saved.map((id) => allowed.get(id));
    return tabs.length === DEFAULT_MIDDLE.length && tabs.every((t) => !!t) && new Set(saved).size === saved.length
      ? (tabs as TabDef[])
      : DEFAULT_MIDDLE;
  });

  readonly tabs = computed<TabDef[]>(() =>
    shellFor(this.auth.currentUser()) === 'crew' ? DEFAULT_TABS.crew : [FIXED_FIRST, ...this.middle(), FIXED_LAST],
  );

  /** Default tabs that were swapped off the bar; More lists them so they're still reachable. */
  readonly offBar = computed<TabDef[]>(() => {
    const on = new Set(this.middle().map((t) => t.id));
    return DEFAULT_MIDDLE.filter((t) => !on.has(t.id));
  });

  readonly customized = computed(() => this.middle() !== DEFAULT_MIDDLE);

  isOnBar(id: string): boolean {
    return this.tabs().some((t) => t.id === id);
  }

  /** Put `tab` in middle slot `index`. If it's already on the bar, the two swap places. */
  place(tab: TabDef, index: number): void {
    const ids = this.middle().map((t) => t.id);
    const from = ids.indexOf(tab.id);
    if (from >= 0) ids[from] = ids[index];
    ids[index] = tab.id;
    this.save(ids);
  }

  reset(): void {
    const user = this.auth.currentUser();
    if (!user) return;
    try {
      localStorage.removeItem(storageKey(user.id));
    } catch {
      /* storage blocked: nothing was saved */
    }
    this.version.update((v) => v + 1);
  }

  private save(ids: string[]): void {
    const user = this.auth.currentUser();
    if (!user) return;
    try {
      localStorage.setItem(storageKey(user.id), JSON.stringify(ids));
    } catch {
      /* storage full or blocked: the change just won't stick */
    }
    this.version.update((v) => v + 1);
  }
}

/** A tool as a tab, when it has its own screen at /tabs/<id>. Placeholder tools can't go on the bar. */
export function toolTab(tool: ToolDef): TabDef | null {
  const id = tool.route?.match(/^\/tabs\/([^/]+)$/)?.[1];
  return id ? { id, label: tool.label, icon: tool.icon } : null;
}

function readIds(userId: string): string[] | null {
  try {
    const raw = localStorage.getItem(storageKey(userId));
    const ids = raw ? (JSON.parse(raw) as unknown) : null;
    return Array.isArray(ids) && ids.every((id) => typeof id === 'string') ? ids : null;
  } catch {
    return null;
  }
}

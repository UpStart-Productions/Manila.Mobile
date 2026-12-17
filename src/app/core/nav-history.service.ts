import { Injectable, inject } from '@angular/core';
import { NavigationCancel, NavigationEnd, NavigationError, Router } from '@angular/router';

/** Bottom-bar roots: landing on one by replacing the page (tab bar, sign-in, workspace switch) starts a fresh trail. */
const TAB_ROOTS = new Set(['/tabs/home', '/tabs/tasks', '/tabs/time', '/tabs/money', '/tabs/more', '/tabs/me', '/tabs/visits']);
const MAX_DEPTH = 50;

/**
 * The trail of screens the person walked through, so Back always returns to the screen they came from
 * (with its query, such as a property's Services tab), however they got there.
 *
 * Every screen is opened with replaceUrl in places, so the browser history can't be trusted for this; the trail is kept
 * here instead. Forward navigation pushes; replaceUrl swaps the top; a tab root reached by replacing resets the trail.
 * Back pops. With nothing to go back to (a push notification or deep link opened the screen), Back uses the screen's
 * fallback, which is its usual parent.
 */
@Injectable({ providedIn: 'root' })
export class NavHistoryService {
  private static instance: NavHistoryService | null = null;
  private readonly router = inject(Router);
  private stack: string[] = [];
  private pending: 'back' | 'root' | null = null;

  constructor() {
    NavHistoryService.instance = this;
    this.router.events.subscribe((e) => {
      if (e instanceof NavigationEnd) this.record(e.urlAfterRedirects);
      else if (e instanceof NavigationCancel || e instanceof NavigationError) this.pending = null;
    });
  }

  /** The service, for plain functions (core/nav.ts). Null until something injects it (AppComponent does at launch). */
  static current(): NavHistoryService | null {
    return NavHistoryService.instance;
  }

  /** True when there is a previous screen in the trail. */
  canGoBack(): boolean {
    return this.stack.length > 1;
  }

  /** Back to the previous screen; with none, to `fallback`. */
  back(fallback: string): Promise<boolean> {
    return this.backPast(null, fallback);
  }

  /**
   * Back past every screen at `skipPrefix` or under it (e.g. a record that was just deleted, and its edit
   * screen), then to the one before; with none left, to `fallback`.
   */
  backPast(skipPrefix: string | null, fallback: string): Promise<boolean> {
    this.stack.pop();
    if (skipPrefix) {
      const skip = (url: string) => {
        const path = pathOf(url);
        return path === skipPrefix || path.startsWith(skipPrefix + '/');
      };
      while (this.stack.length && skip(this.stack[this.stack.length - 1])) this.stack.pop();
    }
    const target = this.stack[this.stack.length - 1];
    if (target) {
      this.pending = 'back';
      return this.router.navigateByUrl(target, { replaceUrl: true });
    }
    this.pending = 'root';
    return this.router.navigateByUrl(fallback, { replaceUrl: true });
  }

  /** The tab bar: open a tab's root as a fresh trail. */
  openRoot(url: string): Promise<boolean> {
    this.pending = 'root';
    return this.router.navigateByUrl(url, { replaceUrl: true });
  }

  private record(url: string): void {
    const mode = this.pending;
    this.pending = null;
    const top = this.stack.length - 1;
    if (mode === 'root') {
      this.stack = [url];
      return;
    }
    if (mode === 'back') {
      // Redirects can change the URL; keep the trail's top in step with where we landed.
      if (top >= 0) this.stack[top] = url;
      else this.stack = [url];
      return;
    }
    if (top >= 0 && this.stack[top] === url) return;
    const replace = !!this.router.getCurrentNavigation()?.extras.replaceUrl;
    if (replace && TAB_ROOTS.has(pathOf(url))) {
      this.stack = [url];
      return;
    }
    if (replace && top >= 0) {
      this.stack[top] = url;
      return;
    }
    // The browser or Android went back on its own: follow it.
    if (top >= 1 && this.stack[top - 1] === url) {
      this.stack.pop();
      return;
    }
    this.stack.push(url);
    if (this.stack.length > MAX_DEPTH) this.stack.splice(0, this.stack.length - MAX_DEPTH);
  }
}

function pathOf(url: string): string {
  return url.split(/[?#]/)[0];
}

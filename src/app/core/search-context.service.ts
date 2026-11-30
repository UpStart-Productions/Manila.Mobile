import { Injectable } from '@angular/core';

/**
 * What the header's search button searches. By default it opens the app-wide search; a screen can
 * take it over while it is showing (a project board filters its own tasks). Screens register on
 * enter and release on leave, so the button always matches the screen in front.
 */
export interface SearchScope {
  /** Runs inside the tap, so a screen can focus its own field and raise the keyboard. */
  start(): void;
}

@Injectable({ providedIn: 'root' })
export class SearchContextService {
  private scope: SearchScope | null = null;

  /** Take over the search button; returns a function that gives it back. */
  use(scope: SearchScope): () => void {
    this.scope = scope;
    return () => {
      if (this.scope === scope) this.scope = null;
    };
  }

  get current(): SearchScope | null {
    return this.scope;
  }
}

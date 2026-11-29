import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiService } from './api.service';
import { SearchResultGroup, SearchResultItem } from './models';

const RECENTS_KEY = 'manila.search.recents';
const OPENED_KEY = 'manila.search.opened';

/** App-wide search (the same GET /search the web app's global search uses) plus recents on the device. */
@Injectable({ providedIn: 'root' })
export class SearchService {
  constructor(private readonly api: ApiService) {}

  search(q: string): Observable<{ groups: SearchResultGroup[] }> {
    return this.api.get<{ groups: SearchResultGroup[] }>('/search', { q });
  }

  recentQueries(): string[] {
    return read<string[]>(RECENTS_KEY) ?? [];
  }

  rememberQuery(q: string): void {
    const t = q.trim();
    if (t.length < 2) return;
    write(RECENTS_KEY, [t, ...this.recentQueries().filter((x) => x.toLowerCase() !== t.toLowerCase())].slice(0, 6));
  }

  recentlyOpened(): SearchResultItem[] {
    return read<SearchResultItem[]>(OPENED_KEY) ?? [];
  }

  rememberOpened(item: SearchResultItem): void {
    write(OPENED_KEY, [item, ...this.recentlyOpened().filter((x) => !(x.id === item.id && x.type === item.type))].slice(0, 8));
  }

  clearRecents(): void {
    localStorage.removeItem(RECENTS_KEY);
    localStorage.removeItem(OPENED_KEY);
  }
}

function read<T>(key: string): T | null {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null') as T | null;
  } catch {
    return null;
  }
}

function write(key: string, value: unknown): void {
  localStorage.setItem(key, JSON.stringify(value));
}

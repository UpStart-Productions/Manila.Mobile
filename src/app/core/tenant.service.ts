import { computed, inject, Injectable, signal } from '@angular/core';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ApiService } from './api.service';
import { AuthService } from './auth.service';
import { homeUrlFor } from './shell';

const STORAGE_KEY = 'manila_tenant_slug';

export interface TenantOption {
  id: string;
  name: string;
  slug: string;
}

/**
 * Multi-tenant (and super-user) workspace selection. The chosen slug is sent as x-tenant-slug on
 * every API call; the API only honors a tenant the person belongs to. Mirrors the web admin
 * TenantService.
 */
@Injectable({ providedIn: 'root' })
export class TenantService {
  private readonly api = inject(ApiService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  readonly tenants = signal<TenantOption[]>([]);
  readonly currentSlug = signal('');
  readonly canSwitch = computed(() => this.tenants().length > 1);

  private headerSlugCache = '';
  private loadPromise: Promise<void> | null = null;

  constructor() {
    this.refreshHeaderSlugCache();
  }

  /** Value for the x-tenant-slug header (empty when the person has only one workspace). */
  headerSlug(): string {
    return this.headerSlugCache;
  }

  reset(): void {
    this.tenants.set([]);
    this.currentSlug.set('');
    this.headerSlugCache = '';
    this.loadPromise = null;
  }

  /** Once per sign-in / restore; concurrent callers share one in-flight request. */
  load(): Promise<void> {
    if (this.loadPromise) return this.loadPromise;
    this.loadPromise = this.loadOnce().finally(() => {
      this.loadPromise = null;
    });
    return this.loadPromise;
  }

  private async loadOnce(): Promise<void> {
    const me = this.auth.currentUser();
    if (!me) {
      this.reset();
      return;
    }
    const slugBefore = this.headerSlugCache;
    try {
      const list = await firstValueFrom(this.api.get<TenantOption[]>('/tenants/mine'));
      this.tenants.set(list);
      const storedValid = slugBefore && list.some((t) => t.slug === slugBefore) ? slugBefore : '';
      const own = list.find((t) => t.id === me.tenantId);
      const slug =
        me.isSuper && list.some((t) => t.slug === slugBefore)
          ? slugBefore
          : storedValid || (list.length === 1 ? list[0].slug : list[0]?.slug ?? own?.slug ?? '');
      this.currentSlug.set(slug);
      if (me.isSuper) {
        if (slug) this.storedSlug = slug;
      } else {
        this.storedSlug = list.length > 1 ? slug : '';
      }
      const slugAfter = this.headerSlugCache;
      if (slugAfter && slugAfter !== slugBefore) {
        await this.auth.loadCurrentUser();
      }
    } catch {
      this.tenants.set([]);
    }
  }

  async switchTo(slug: string): Promise<void> {
    if (!slug || slug === this.currentSlug()) return;
    this.storedSlug = slug;
    this.currentSlug.set(slug);
    await this.auth.loadCurrentUser();
    // The role may differ in the new workspace, and with it the whole app (core/shell.ts).
    await this.router.navigateByUrl(homeUrlFor(this.auth.currentUser()), { replaceUrl: true });
  }

  private set storedSlug(v: string) {
    if (v?.trim()) localStorage.setItem(STORAGE_KEY, v.trim());
    else localStorage.removeItem(STORAGE_KEY);
    this.refreshHeaderSlugCache();
  }

  private refreshHeaderSlugCache(): void {
    this.headerSlugCache = localStorage.getItem(STORAGE_KEY) ?? '';
  }
}
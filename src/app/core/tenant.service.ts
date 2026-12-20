import { computed, inject, Injectable, signal } from '@angular/core';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ApiService } from './api.service';
import { AuthService } from './auth.service';
import { homeUrlFor, shellFor } from './shell';

const STORAGE_KEY = 'manila_tenant_slug';

export interface TenantOption {
  id: string;
  name: string;
  slug: string;
  /** Rental properties this login is assigned to in that workspace (ClientAssignment). */
  rentalPropertyCount?: number;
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

  /** Clears x-tenant-slug when a super user starts impersonating (matches web AuthStore). */
  clearWorkspaceSlugForImpersonation(): void {
    this.storedSlug = '';
    this.currentSlug.set('');
  }

  /** Once per sign-in / restore; concurrent callers share one in-flight request. */
  load(): Promise<void> {
    if (this.loadPromise) return this.loadPromise;
    this.loadPromise = this.loadOnce()
      .then(() => this.ensureWorkspaceWithRentalProperties())
      .finally(() => {
        this.loadPromise = null;
      });
    return this.loadPromise;
  }

  /**
   * Pull-to-refresh and other explicit reloads: re-resolve workspace (and x-tenant-slug) and
   * reload /users/me so property assignments and role match the API without signing out.
   */
  async syncSession(): Promise<void> {
    this.loadPromise = null;
    await this.loadOnce();
    await this.auth.loadCurrentUser();
    await this.ensureWorkspaceWithRentalProperties();
  }

  /**
   * Crew on live + test often land in a workspace with zero properties. Try another membership
   * before showing an empty home (pull-to-refresh calls syncSession).
   */
  async ensureWorkspaceWithRentalProperties(): Promise<void> {
    // Crew need a workspace with People assignments; admins and explicit tenant picks are not overridden.
    if (shellFor(this.auth.currentUser()) !== 'crew') return;
    if (this.tenants().length < 2) return;
    if ((await this.rentalPropertyCountForCurrentWorkspace()) > 0) return;

    const startSlug = this.currentSlug();
    const ordered = [...this.tenants()].sort(
      (a, b) => (b.rentalPropertyCount ?? 0) - (a.rentalPropertyCount ?? 0),
    );
    for (const t of ordered) {
      if (t.slug === startSlug) continue;
      await this.applyWorkspaceSlug(t.slug);
      if ((await this.rentalPropertyCountForCurrentWorkspace()) > 0) return;
    }
    await this.applyWorkspaceSlug(startSlug);
  }

  private async rentalPropertyCountForCurrentWorkspace(): Promise<number> {
    try {
      const list = await firstValueFrom(this.api.get<unknown[]>('/stays/properties'));
      return list.length;
    } catch {
      return -1;
    }
  }

  private async applyWorkspaceSlug(slug: string): Promise<void> {
    if (!slug) return;
    this.storedSlug = slug;
    this.currentSlug.set(slug);
    await this.auth.loadCurrentUser();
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
      const slug =
        me.isSuper && list.some((t) => t.slug === slugBefore)
          ? slugBefore
          : this.pickWorkspaceSlug(list, slugBefore, me.tenantId);
      this.currentSlug.set(slug);
      if (me.isSuper) {
        if (slug) this.storedSlug = slug;
      } else {
        this.storedSlug = list.length > 1 ? slug : '';
      }
      if (this.headerSlugCache !== slugBefore || this.currentSlug() !== slugBefore) {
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

  /** Saved choice when still valid, then the API's tenant, then (crew only) a workspace with rentals. */
  private pickWorkspaceSlug(list: TenantOption[], stored: string, meTenantId: string | null): string {
    if (!list.length) return '';
    if (list.length === 1) return list[0].slug;
    const storedRow = stored ? list.find((t) => t.slug === stored) : undefined;
    if (storedRow) return stored;
    const own = list.find((t) => t.id === meTenantId);
    if (own) return own.slug;
    const withRentals = list.filter((t) => (t.rentalPropertyCount ?? 0) > 0);
    if (withRentals.length) return withRentals[0].slug;
    return list[0].slug;
  }
}
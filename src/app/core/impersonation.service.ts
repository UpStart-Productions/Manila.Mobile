import { computed, inject, Injectable, signal } from '@angular/core';
import { TenantService } from './tenant.service';

const KEYS = {
  impersonatedUserId: 'manila_impersonated_user_id',
  impersonatedName: 'manila_impersonated_name',
} as const;

/**
 * Platform operators act as another user via x-impersonate-user-id (same keys as the web admin).
 * Starting impersonation clears the workspace slug so the API uses the target's tenant.
 */
@Injectable({ providedIn: 'root' })
export class ImpersonationService {
  private readonly tenant = inject(TenantService);

  readonly userId = signal(localStorage.getItem(KEYS.impersonatedUserId) ?? '');
  readonly userName = signal(localStorage.getItem(KEYS.impersonatedName) ?? '');
  readonly active = computed(() => !!this.userId().trim());

  headerUserId(): string {
    return this.userId().trim();
  }

  start(id: string, name: string): void {
    localStorage.setItem(KEYS.impersonatedUserId, id);
    localStorage.setItem(KEYS.impersonatedName, name.trim());
    this.userId.set(id);
    this.userName.set(name.trim());
    this.tenant.clearWorkspaceSlugForImpersonation();
  }

  stop(): void {
    localStorage.removeItem(KEYS.impersonatedUserId);
    localStorage.removeItem(KEYS.impersonatedName);
    this.userId.set('');
    this.userName.set('');
  }
}
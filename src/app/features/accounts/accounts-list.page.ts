import { Component, computed, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import {
  IonContent,
  IonSearchbar,
  IonRefresher,
  IonRefresherContent,
  IonList,
  IonItem,
  IonLabel,
  IonSkeletonText,
  RefresherCustomEvent,
} from '@ionic/angular/standalone';
import { LucideAngularModule } from 'lucide-angular';
import { DetailHeaderComponent } from '../../shared/detail-header.component';
import { AccountsService } from '../../core/accounts.service';
import { Account } from '../../core/models';
import { apiErrorMessage, initials } from '../../shared/initials';

@Component({
  selector: 'app-accounts-list',
  templateUrl: 'accounts-list.page.html',
  styles: [':host .row-chevron { color: var(--manila-text-faint); }'],
  imports: [
    RouterLink,
    LucideAngularModule,
    DetailHeaderComponent,
    IonContent,
    IonSearchbar,
    IonRefresher,
    IonRefresherContent,
    IonList,
    IonItem,
    IonLabel,
    IonSkeletonText,
  ],
})
export class AccountsListPage {
  readonly initials = initials;
  readonly skeletonRows = [1, 2, 3, 4, 5, 6];

  readonly accounts = signal<Account[]>([]);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly query = signal('');

  /** Clients first, then every other account, each filtered by the search box. */
  readonly groups = computed(() => {
    const q = this.query().trim().toLowerCase();
    const matches = this.accounts().filter(
      (a) => !q || a.name.toLowerCase().includes(q) || (a.code ?? '').toLowerCase().includes(q) || (a.city ?? '').toLowerCase().includes(q),
    );
    const clients = matches.filter((a) => a.journey === 'CLIENT');
    const others = matches.filter((a) => a.journey !== 'CLIENT');
    return [
      { label: 'Clients', items: clients },
      { label: 'Other accounts', items: others },
    ].filter((g) => g.items.length);
  });

  constructor(private readonly accountsService: AccountsService) {
    void this.load();
  }

  subtitle(account: Account): string | null {
    const place = [account.city, account.state].filter(Boolean).join(', ');
    return place || account.email || account.category || null;
  }

  async refresh(event: RefresherCustomEvent): Promise<void> {
    await this.load(false);
    await event.target.complete();
  }

  private async load(showSkeleton = true): Promise<void> {
    if (showSkeleton) this.loading.set(true);
    try {
      this.accounts.set(await firstValueFrom(this.accountsService.list()));
      this.error.set(null);
    } catch (err) {
      this.error.set(apiErrorMessage(err, 'accounts'));
    } finally {
      this.loading.set(false);
    }
  }
}

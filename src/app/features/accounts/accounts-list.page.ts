import { Component, computed, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { ViewWillEnter } from '@ionic/angular/standalone';
import { firstValueFrom } from 'rxjs';
import {
  IonContent,
  IonRefresher,
  IonRefresherContent,
  IonList,
  IonItem,
  IonLabel,
  RefresherCustomEvent,
} from '@ionic/angular/standalone';
import { LucideAngularModule } from 'lucide-angular';
import { MainHeaderComponent } from '../../shared/main-header.component';
import { AccountsService } from '../../core/accounts.service';
import { Account } from '../../core/models';
import { apiErrorMessage, initials } from '../../shared/initials';
import { SkeletonListComponent } from '../../shared/skeleton-list.component';
import { AccountsSheetService } from '../../shared/sheets/accounts-sheet.service';

@Component({
  selector: 'app-accounts-list',
  templateUrl: 'accounts-list.page.html',
  imports: [
    RouterLink,
    LucideAngularModule,
    MainHeaderComponent,
    IonContent,
    IonRefresher,
    IonRefresherContent,
    IonList,
    IonItem,
    IonLabel,
    SkeletonListComponent,
  ],
})
export class AccountsListPage implements ViewWillEnter {
  readonly initials = initials;

  readonly accounts = signal<Account[]>([]);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  /** Clients first, then every other account. */
  readonly groups = computed(() => {
    const all = this.accounts();
    const clients = all.filter((a) => a.journey === 'CLIENT');
    const others = all.filter((a) => a.journey !== 'CLIENT');
    return [
      { label: 'Clients', items: clients },
      { label: 'Other accounts', items: others },
    ].filter((g) => g.items.length);
  });

  constructor(
    private readonly accountsService: AccountsService,
    private readonly router: Router,
    private readonly accountSheets: AccountsSheetService,
  ) {}

  ionViewWillEnter(): void {
    void this.load(this.accounts().length === 0);
  }

  async addAccount(): Promise<void> {
    const saved = await this.accountSheets.openForm();
    if (!saved) return;
    await this.load(false);
    void this.router.navigate(['/tabs/accounts', saved.id]);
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

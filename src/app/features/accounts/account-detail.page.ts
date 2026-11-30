import { Component, computed, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import {
  IonContent,
  IonRefresher,
  IonRefresherContent,
  IonList,
  IonItem,
  IonLabel,
  IonSkeletonText,
  RefresherCustomEvent,
} from '@ionic/angular/standalone';
import { LucideAngularModule } from 'lucide-angular';
import { Browser } from '@capacitor/browser';
import { DetailHeaderComponent } from '../../shared/detail-header.component';
import { MenuItem } from '../../core/overlays.service';
import { WEB_APP_URL } from '../../core/record-links';
import { AccountsService } from '../../core/accounts.service';
import { ProjectsService } from '../../core/projects.service';
import { Account, Project } from '../../core/models';
import { apiErrorMessage, tileStyle } from '../../shared/initials';
import { SkeletonListComponent } from '../../shared/skeleton-list.component';

@Component({
  selector: 'app-account-detail',
  templateUrl: 'account-detail.page.html',
  imports: [SkeletonListComponent, 
    RouterLink,
    LucideAngularModule,
    DetailHeaderComponent,
    IonContent,
    IonRefresher,
    IonRefresherContent,
    IonList,
    IonItem,
    IonLabel,
    IonSkeletonText,
  ],
})
export class AccountDetailPage {
  readonly tileStyle = tileStyle;
  private readonly id: string;

  readonly account = signal<Account | null>(null);
  readonly error = signal<string | null>(null);
  readonly projects = signal<Project[]>([]);
  readonly projectsLoading = signal(true);
  readonly projectsError = signal<string | null>(null);

  readonly place = computed(() => {
    const a = this.account();
    return a ? [a.city, a.state].filter(Boolean).join(', ') : '';
  });

  readonly heroSubtitle = computed(() => {
    const a = this.account();
    return a ? [a.category, this.place()].filter(Boolean).join(' · ') : '';
  });

  /** ••• menu: contact shortcuts plus a way to the full record on the web. */
  readonly menu = computed<MenuItem[]>(() => {
    const a = this.account();
    if (!a) return [];
    const items: MenuItem[] = [];
    if (a.phone) items.push({ label: `Call ${a.phone}`, handler: () => void (window.location.href = `tel:${a.phone}`) });
    if (a.email) items.push({ label: `Email ${a.email}`, handler: () => void (window.location.href = `mailto:${a.email}`) });
    items.push({ label: 'Open in Manila on the web', handler: () => Browser.open({ url: `${WEB_APP_URL}/accounts/${a.id}` }) });
    return items;
  });

  readonly websiteUrl = computed(() => {
    const site = this.account()?.website?.trim();
    if (!site) return null;
    return /^https?:\/\//i.test(site) ? site : `https://${site}`;
  });

  readonly mapsUrl = computed(() => {
    const a = this.account();
    const where = a ? [a.address, a.city, a.state, a.zip].filter(Boolean).join(', ') : '';
    return where ? `https://maps.apple.com/?q=${encodeURIComponent(where)}` : null;
  });

  constructor(
    route: ActivatedRoute,
    private readonly accountsService: AccountsService,
    private readonly projectsService: ProjectsService,
  ) {
    this.id = route.snapshot.paramMap.get('id') ?? '';
    void this.load();
  }

  async refresh(event: RefresherCustomEvent): Promise<void> {
    await this.load();
    await event.target.complete();
  }

  private async load(): Promise<void> {
    await Promise.all([this.loadAccount(), this.loadProjects()]);
  }

  private async loadAccount(): Promise<void> {
    try {
      this.account.set(await firstValueFrom(this.accountsService.get(this.id)));
      this.error.set(null);
    } catch (err) {
      this.error.set(apiErrorMessage(err, 'this account'));
    }
  }

  private async loadProjects(): Promise<void> {
    try {
      const projects = await firstValueFrom(this.projectsService.list(this.id));
      this.projects.set([...projects].sort((a, b) => Number(b.isActive) - Number(a.isActive)));
      this.projectsError.set(null);
    } catch (err) {
      this.projectsError.set(apiErrorMessage(err, 'projects'));
    } finally {
      this.projectsLoading.set(false);
    }
  }
}

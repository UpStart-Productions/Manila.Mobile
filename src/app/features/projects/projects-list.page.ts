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
  IonButton,
  RefresherCustomEvent,
} from '@ionic/angular/standalone';
import { LucideAngularModule } from 'lucide-angular';
import { DetailHeaderComponent } from '../../shared/detail-header.component';
import { ProjectsService } from '../../core/projects.service';
import { Project } from '../../core/models';
import { apiErrorMessage } from '../../shared/initials';
import { ProjectIconComponent } from '../../shared/project-icon.component';
import { SkeletonListComponent } from '../../shared/skeleton-list.component';

@Component({
  selector: 'app-projects-list',
  templateUrl: 'projects-list.page.html',
  imports: [ProjectIconComponent, 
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
    SkeletonListComponent,
    IonButton,
  ],
})
export class ProjectsListPage {

  readonly projects = signal<Project[]>([]);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly query = signal('');
  readonly showArchived = signal(false);

  readonly archivedCount = computed(() => this.projects().filter((p) => !p.isActive).length);

  /** Projects grouped under their account, accounts A to Z, internal projects last. */
  readonly groups = computed(() => {
    const q = this.query().trim().toLowerCase();
    const visible = this.projects().filter((p) => {
      if (q) return p.name.toLowerCase().includes(q) || (p.client?.name ?? '').toLowerCase().includes(q);
      return p.isActive || this.showArchived();
    });
    const byAccount = new Map<string, Project[]>();
    for (const p of visible) {
      const key = p.client?.name ?? '';
      byAccount.set(key, [...(byAccount.get(key) ?? []), p]);
    }
    return [...byAccount.entries()]
      .sort(([a], [b]) => (!a ? 1 : !b ? -1 : a.localeCompare(b)))
      .map(([label, items]) => ({ label: label || 'No account', items }));
  });

  constructor(private readonly projectsService: ProjectsService) {
    void this.load();
  }

  async refresh(event: RefresherCustomEvent): Promise<void> {
    await this.load(false);
    await event.target.complete();
  }

  private async load(showSkeleton = true): Promise<void> {
    if (showSkeleton) this.loading.set(true);
    try {
      this.projects.set(await firstValueFrom(this.projectsService.list()));
      this.error.set(null);
    } catch (err) {
      this.error.set(apiErrorMessage(err, 'projects'));
    } finally {
      this.loading.set(false);
    }
  }
}

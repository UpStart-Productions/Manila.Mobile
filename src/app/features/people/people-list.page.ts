import { Component, computed, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { PeopleSheetService } from '../../shared/sheets/people-sheet.service';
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
import { DetailHeaderComponent } from '../../shared/detail-header.component';
import { PeopleService } from '../../core/people.service';
import { Contact, contactName } from '../../core/models';
import { apiErrorMessage, initials, personColor } from '../../shared/initials';
import { resolveAssetUrl } from '../../core/asset-url.util';
import { SkeletonListComponent } from '../../shared/skeleton-list.component';

@Component({
  selector: 'app-people-list',
  templateUrl: 'people-list.page.html',
  imports: [
    LucideAngularModule,
    DetailHeaderComponent,
    IonContent,
    IonRefresher,
    IonRefresherContent,
    IonList,
    IonItem,
    IonLabel,
    SkeletonListComponent,
  ],
})
export class PeopleListPage {
  readonly initials = initials;
  readonly personColor = personColor;
  readonly resolveAssetUrl = resolveAssetUrl;
  readonly contactName = contactName;

  readonly people = signal<Contact[]>([]);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly visible = computed(() =>
    this.people()
      .map((c) => ({ c, name: contactName(c) }))
      .sort((a, b) => a.name.localeCompare(b.name)),
  );

  constructor(
    private readonly peopleService: PeopleService,
    private readonly peopleSheets: PeopleSheetService,
  ) {
    void this.load();
  }

  openPerson(c: Contact): void {
    void this.peopleSheets.open(c.id);
  }

  async addPerson(): Promise<void> {
    const saved = await this.peopleSheets.openForm();
    if (saved) await this.load(false);
  }

  primaryEmail(c: Contact): string | null {
    return c.emails.find((e) => e.isPrimary)?.email ?? c.emails[0]?.email ?? null;
  }

  subtitle(c: Contact): string | null {
    return c.title || c.accountLinks[0]?.client.name || this.primaryEmail(c);
  }

  async refresh(event: RefresherCustomEvent): Promise<void> {
    await this.load(false);
    await event.target.complete();
  }

  private async load(showSkeleton = true): Promise<void> {
    if (showSkeleton) this.loading.set(true);
    try {
      this.people.set(await firstValueFrom(this.peopleService.list()));
      this.error.set(null);
    } catch (err) {
      this.error.set(apiErrorMessage(err, 'people'));
    } finally {
      this.loading.set(false);
    }
  }
}
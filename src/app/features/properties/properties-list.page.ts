import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import {
  IonContent,
  IonRefresher,
  IonRefresherContent,
  RefresherCustomEvent,
  ViewWillEnter,
} from '@ionic/angular/standalone';
import { LucideAngularModule } from 'lucide-angular';
import { DetailHeaderComponent } from '../../shared/detail-header.component';
import { SkeletonListComponent } from '../../shared/skeleton-list.component';
import { RentalProperty, StaysService, propertyAddressLine } from '../../core/stays.service';
import { resolveAssetUrl } from '../../core/asset-url.util';
import { apiErrorMessage } from '../../shared/initials';
import { TenantService } from '../../core/tenant.service';

/** Rentals the signed-in person reaches (Tools → Properties). */
@Component({
  selector: 'app-properties-list',
  imports: [
    RouterLink,
    LucideAngularModule,
    DetailHeaderComponent,
    SkeletonListComponent,
    IonContent,
    IonRefresher,
    IonRefresherContent,
  ],
  template: `
    <app-detail-header backHref="/tabs/more" title="Properties"></app-detail-header>
    <ion-content class="manila-list-content">
      <ion-refresher slot="fixed" (ionRefresh)="refresh($event)"><ion-refresher-content></ion-refresher-content></ion-refresher>

      @if (loading()) {
        <app-skeleton-list [rows]="6" lead="circle"></app-skeleton-list>
      } @else if (error()) {
        <div class="manila-state">
          <div class="manila-state-icon"><i-lucide name="cloud-off" [size]="26"></i-lucide></div>
          <h2>Properties did not load</h2>
          <p>{{ error() }}</p>
        </div>
      } @else if (!properties().length) {
        <div class="manila-state">
          <div class="manila-state-icon"><i-lucide name="house" [size]="26"></i-lucide></div>
          <h2>No properties yet</h2>
          <p>Add rental properties in Manila on the web, or ask to be added to a property’s People list.</p>
        </div>
      } @else {
        <div class="manila-card">
          @for (p of properties(); track p.clientId) {
            <a class="manila-row" [routerLink]="['/tabs/properties', p.clientId]">
              @if (p.photoUrl; as photo) {
                <span class="manila-avatar" aria-hidden="true">
                  <img [src]="resolveAssetUrl(photo, 'sm')" alt="" loading="lazy" />
                </span>
              } @else {
                <span class="manila-tile"><i-lucide name="house" [size]="18"></i-lucide></span>
              }
              <span class="manila-row__text">
                <span class="manila-row__title">{{ p.clientName }}</span>
                @if (subtitle(p); as sub) {
                  <span class="manila-row__sub">{{ sub }}</span>
                }
              </span>
              <i-lucide name="chevron-right" [size]="18" class="t-muted"></i-lucide>
            </a>
          }
        </div>
      }
    </ion-content>
  `,
})
export class PropertiesListPage implements ViewWillEnter {
  private readonly stays = inject(StaysService);
  private readonly tenant = inject(TenantService);

  readonly resolveAssetUrl = resolveAssetUrl;
  readonly properties = signal<RentalProperty[]>([]);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  private loadedForSlug = '';

  ionViewWillEnter(): void {
    const slug = this.tenant.currentSlug();
    const workspaceChanged = !!slug && slug !== this.loadedForSlug;
    void this.load(workspaceChanged || this.properties().length === 0);
  }

  async refresh(event: RefresherCustomEvent): Promise<void> {
    await this.load(false);
    await event.target.complete();
  }

  subtitle(p: RentalProperty): string | null {
    return propertyAddressLine(p.address) ?? p.propertyType?.replace(/_/g, ' ') ?? null;
  }

  private async load(showSkeleton: boolean): Promise<void> {
    if (showSkeleton) {
      this.loading.set(true);
      this.properties.set([]);
      this.error.set(null);
    }
    try {
      this.properties.set(await firstValueFrom(this.stays.properties()));
      this.error.set(null);
      this.loadedForSlug = this.tenant.currentSlug();
    } catch (err) {
      this.properties.set([]);
      this.error.set(apiErrorMessage(err, 'properties'));
    } finally {
      this.loading.set(false);
    }
  }
}
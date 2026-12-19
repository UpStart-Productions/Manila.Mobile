import { Component, Input, OnInit, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import {
  IonButton,
  IonButtons,
  IonContent,
  IonHeader,
  IonSkeletonText,
  IonTitle,
  IonToolbar,
  ModalController,
} from '@ionic/angular/standalone';
import { firstValueFrom } from 'rxjs';
import { LucideAngularModule } from 'lucide-angular';
import { PeopleService } from '../../core/people.service';
import { PeopleSheetService } from '../../shared/sheets/people-sheet.service';
import { Contact, contactName } from '../../core/models';
import { apiErrorMessage, initials, personColor } from '../../shared/initials';
import { resolveAssetUrl } from '../../core/asset-url.util';
import { RichContentComponent } from '../../shared/rich-text/rich-content.component';

@Component({
  selector: 'app-person-detail-sheet',
  imports: [
    LucideAngularModule,
    IonHeader,
    IonToolbar,
    IonButtons,
    IonButton,
    IonTitle,
    IonContent,
    IonSkeletonText,
    RichContentComponent,
  ],
  template: `
    <ion-header class="manila-surface">
      <ion-toolbar>
        <ion-title>{{ contact() ? contactName(contact()!) : 'Person' }}</ion-title>
        <ion-buttons slot="start">
          @if (contact()) {
            <ion-button (click)="edit()" aria-label="Edit person"><i-lucide name="square-pen" [size]="22"></i-lucide></ion-button>
          }
        </ion-buttons>
        <ion-buttons slot="end">
          <ion-button (click)="close()" aria-label="Close"><i-lucide name="x" [size]="24"></i-lucide></ion-button>
        </ion-buttons>
      </ion-toolbar>
    </ion-header>
    <ion-content class="manila-surface person-sheet-content">
      @if (contact(); as c) {
        @let name = contactName(c);
        <div class="person-sheet-hero">
          <span class="manila-avatar manila-avatar--xl" [class]="c.avatarUrl ? '' : personColor(name)">
            @if (c.avatarUrl) {
              <img [src]="resolveAssetUrl(c.avatarUrl, 'sm')" alt="" loading="lazy" />
            } @else {
              {{ initials(name) }}
            }
          </span>
          @if (c.title) {
            <p class="t-secondary">{{ c.title }}</p>
          }
        </div>
        <div class="manila-chip-row person-sheet-chips">
          @if (c.phone) {
            <a class="manila-chip" [href]="'tel:' + c.phone"><i-lucide name="phone" [size]="14"></i-lucide>Call</a>
          }
          @if (c.linkedInUrl) {
            <a class="manila-chip" [href]="c.linkedInUrl" target="_blank" rel="noopener"><i-lucide name="link" [size]="14"></i-lucide>LinkedIn</a>
          }
          @if (websiteUrl(); as url) {
            <a class="manila-chip" [href]="url" target="_blank" rel="noopener"><i-lucide name="globe" [size]="14"></i-lucide>Website</a>
          }
        </div>

        @if (primaryEmail() || c.accountLinks.length || c.tags.length || c.notes) {
          <div class="person-sheet-details">
            @if (primaryEmail(); as email) {
              <a class="person-sheet-line" [href]="'mailto:' + email">
                <i-lucide name="mail" [size]="16"></i-lucide>
                <span class="t-body t-ellipsis">{{ email }}</span>
              </a>
            }
            @for (link of c.accountLinks; track link.clientId) {
              <button type="button" class="person-sheet-line" (click)="openAccount(link.client.id)">
                <i-lucide name="building-2" [size]="16"></i-lucide>
                <span class="manila-row__text">
                  <span class="manila-row__title t-ellipsis">{{ link.client.name }}</span>
                  @if (link.role) {
                    <span class="manila-row__sub t-ellipsis">{{ link.role }}</span>
                  }
                </span>
                <i-lucide name="chevron-right" [size]="16" class="person-sheet-line__chev"></i-lucide>
              </button>
            }
            @if (c.tags.length) {
              <div class="person-sheet-line person-sheet-line--tags">
                <div class="manila-chip-row">
                  @for (tag of c.tags; track tag) {
                    <span class="manila-chip manila-chip--muted">{{ tag }}</span>
                  }
                </div>
              </div>
            }
            @if (c.notes) {
              <app-rich-content class="person-sheet-notes" [content]="c.notes" klass="t-body t-muted" />
            }
          </div>
        }
      } @else if (error()) {
        <div class="manila-state">
          <div class="manila-state-icon"><i-lucide name="cloud-off" [size]="26"></i-lucide></div>
          <h2>This person did not load</h2>
          <p>{{ error() }}</p>
        </div>
      } @else {
        <div class="person-sheet-hero">
          <ion-skeleton-text [animated]="true" class="person-sheet-skel-avatar"></ion-skeleton-text>
          <ion-skeleton-text [animated]="true" class="manila-skel-line"></ion-skeleton-text>
        </div>
      }
    </ion-content>
  `,
  styles: [
    `
      /* Sheet-only: centred hero above scrollable fields. */
      .person-sheet-content {
        --padding-bottom: calc(var(--space-4) + var(--ion-safe-area-bottom, 0px));
      }
      .person-sheet-hero {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: var(--space-2);
        padding: var(--space-3) var(--space-5) var(--space-2);
        text-align: center;
      }
      .person-sheet-chips {
        justify-content: center;
        padding: 0 var(--space-5) var(--space-3);
      }
      .person-sheet-details {
        display: flex;
        flex-direction: column;
        gap: var(--space-1);
        padding: 0 var(--space-5) var(--space-4);
      }
      .person-sheet-line {
        display: flex;
        align-items: center;
        gap: var(--space-3);
        min-height: var(--size-control);
        padding: var(--space-1) 0;
        border: 0;
        background: transparent;
        color: var(--manila-navy);
        text-align: start;
        text-decoration: none;
        -webkit-tap-highlight-color: transparent;

        > i-lucide:first-child {
          flex: 0 0 auto;
          color: var(--manila-text-muted);
        }

        .manila-row__text {
          flex: 1;
          min-width: 0;
        }
      }
      button.person-sheet-line:active {
        opacity: 0.7;
      }
      .person-sheet-line__chev {
        flex: 0 0 auto;
        color: var(--manila-text-faint);
      }
      .person-sheet-line--tags {
        align-items: flex-start;

        .manila-chip-row {
          flex: 1;
          min-width: 0;
          gap: var(--space-1);
        }
      }
      .person-sheet-notes {
        margin: var(--space-2) 0 0;
        padding: var(--space-2) 0 0;
        border-top: 1px solid var(--manila-border);
      }
      .person-sheet-skel-avatar {
        width: var(--size-avatar-xl);
        height: var(--size-avatar-xl);
        border-radius: 50%;
      }
    `,
  ],
})
export class PersonDetailSheet implements OnInit {
  @Input() id = '';

  private readonly modal = inject(ModalController);
  private readonly peopleService = inject(PeopleService);
  private readonly peopleSheets = inject(PeopleSheetService);
  private readonly router = inject(Router);

  readonly initials = initials;
  readonly personColor = personColor;
  readonly resolveAssetUrl = resolveAssetUrl;
  readonly contactName = contactName;

  readonly contact = signal<Contact | null>(null);
  readonly error = signal<string | null>(null);

  readonly primaryEmail = computed(() => {
    const c = this.contact();
    if (!c) return null;
    return c.emails.find((e) => e.isPrimary)?.email ?? c.emails[0]?.email ?? null;
  });

  readonly websiteUrl = computed(() => {
    const site = this.contact()?.personalUrl?.trim();
    if (!site) return null;
    return /^https?:\/\//i.test(site) ? site : `https://${site}`;
  });

  ngOnInit(): void {
    void this.load();
  }

  close(): void {
    void this.modal.dismiss();
  }

  async edit(): Promise<void> {
    const id = this.contact()?.id;
    if (!id) return;
    const saved = await this.peopleSheets.openForm(id);
    if (saved) this.contact.set(saved);
  }

  async openAccount(clientId: string): Promise<void> {
    await this.modal.dismiss();
    await this.router.navigate(['/tabs/accounts', clientId]);
  }

  private async load(): Promise<void> {
    try {
      this.contact.set(await firstValueFrom(this.peopleService.get(this.id)));
      this.error.set(null);
    } catch (err) {
      this.error.set(apiErrorMessage(err, 'this person'));
    }
  }
}
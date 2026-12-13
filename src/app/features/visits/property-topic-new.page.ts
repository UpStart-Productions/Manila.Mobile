import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { IonContent, IonFooter } from '@ionic/angular/standalone';
import { LucideAngularModule } from 'lucide-angular';
import { DetailHeaderComponent } from '../../shared/detail-header.component';
import { CommentComposerComponent } from '../../shared/rich-text/comment-composer.component';
import { PropertyMessagesService } from '../../core/property-messages.service';
import { ReceiptCameraService, ReceiptCaptureError } from '../../core/receipt-camera.service';
import { resolveAssetUrl } from '../../core/asset-url.util';

/**
 * Start a topic at a property: a title, the first message, and who should see it (tag them with @; only the people in a
 * topic see it). Every topic is about a visit: the page is opened from a visit's messages (?visitId=…). Urgent topics
 * are pinned and stay open until someone resolves them.
 */
@Component({
  selector: 'app-property-topic-new',
  imports: [FormsModule, LucideAngularModule, DetailHeaderComponent, CommentComposerComponent, IonContent, IonFooter],
  template: `
    <app-detail-header [backHref]="backHref" title="New topic"></app-detail-header>
    <ion-content class="manila-list-content">
      <p class="manila-note">Only the people you tag with @, and admins, see this topic. Urgent topics stay at the top until someone marks them resolved.</p>

      @if (photos().length) {
        <div class="manila-page-pad">
          <div class="manila-comment__photos">
            @for (p of photos(); track p) {
              <span class="manila-comment__photo"><img [src]="resolveAssetUrl(p, 'md')" alt="Photo to send" /></span>
            }
          </div>
        </div>
      }

      @if (error()) {
        <p class="manila-error">{{ error() }}</p>
      }
    </ion-content>
    <!-- The whole topic in one box: title on top, the first message (@ to tag), camera, Urgent flag, send. -->
    <ion-footer>
      <app-comment-composer
        [mentions]="{ clientId, context: 'property' }"
        [busy]="saving()"
        [photo]="true"
        [photoBusy]="uploading()"
        (send)="save($event)"
        (photoClick)="addPhoto()"
      >
        <label composerHead class="manila-composer-title">
          <span>Title</span>
          <input type="text" [(ngModel)]="title" maxlength="160" autocapitalize="sentences" enterkeyhint="next" />
        </label>
        <button
          composerTools
          type="button"
          class="manila-icon-btn"
          [class.is-urgent]="urgent"
          [attr.aria-pressed]="urgent"
          aria-label="Urgent"
          (mousedown)="$event.preventDefault()"
          (click)="urgent = !urgent"
        >
          <i-lucide name="flag" [size]="22"></i-lucide>
        </button>
        @if (urgent) {
          <span composerTools class="manila-urgent-label">Urgent</span>
        }
      </app-comment-composer>
    </ion-footer>
  `,
})
export class PropertyTopicNewPage {
  private readonly service = inject(PropertyMessagesService);
  private readonly camera = inject(ReceiptCameraService);
  private readonly router = inject(Router);
  private readonly params = inject(ActivatedRoute).snapshot;

  readonly clientId = this.params.paramMap.get('clientId') ?? '';
  readonly visitId = this.params.queryParamMap.get('visitId');
  readonly backHref = `/tabs/visits/properties/${this.clientId}/messages${this.visitId ? `?visitId=${this.visitId}` : ''}`;
  readonly resolveAssetUrl = resolveAssetUrl;

  title = '';
  urgent = false;
  readonly photos = signal<string[]>([]);
  readonly saving = signal(false);
  readonly uploading = signal(false);
  readonly error = signal<string | null>(null);

  async addPhoto(): Promise<void> {
    try {
      const shot = await this.camera.capture('prompt');
      if (!shot) return;
      this.uploading.set(true);
      const { url } = await firstValueFrom(this.service.uploadPhoto(this.clientId, shot.blob, shot.fileName));
      this.photos.update((list) => [...list, url].slice(0, 6));
    } catch (err) {
      this.error.set(err instanceof ReceiptCaptureError ? err.message : `The photo did not upload. ${serverMessage(err) ?? 'Try again.'}`);
    } finally {
      this.uploading.set(false);
    }
  }

  async save(body: string): Promise<void> {
    if (this.saving()) return;
    const visitId = this.visitId;
    if (!visitId) {
      this.error.set('Start a topic from the service it is about: open the service and tap Messages.');
      return;
    }
    if (!this.title.trim()) {
      this.error.set('Give the topic a title.');
      return;
    }
    if (!body.includes('mention')) {
      this.error.set('Tag at least one person with @. Only the people in a topic see it.');
      return;
    }
    this.saving.set(true);
    this.error.set(null);
    try {
      const t = await firstValueFrom(
        this.service.create(this.clientId, { title: this.title.trim(), body, photos: this.photos(), visitId, urgent: this.urgent }),
      );
      await this.router.navigate(['/tabs/visits/properties', this.clientId, 'messages', t.id], { replaceUrl: true, queryParams: { visitId } });
    } catch (err) {
      this.error.set(serverMessage(err) ?? 'The topic did not start. Try again.');
    } finally {
      this.saving.set(false);
    }
  }
}

/** The API's reason (Nest sends { message: string | string[] }), so a failure says why. */
function serverMessage(err: unknown): string | null {
  const m = (err as { error?: { message?: string | string[] } })?.error?.message;
  if (Array.isArray(m)) return m.join(' ');
  return typeof m === 'string' && m.trim() ? m : null;
}

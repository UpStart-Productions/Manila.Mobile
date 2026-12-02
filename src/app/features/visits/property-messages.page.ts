import { Component, ViewChild, inject, signal } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import { Keyboard } from '@capacitor/keyboard';
import { ActivatedRoute } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { IonContent, IonFooter, IonLabel, IonRefresher, IonRefresherContent, IonSegment, IonSegmentButton, IonSpinner, ModalController, RefresherCustomEvent, ToastController } from '@ionic/angular/standalone';
import { LucideAngularModule } from 'lucide-angular';
import { DetailHeaderComponent } from '../../shared/detail-header.component';
import { CommentComposerComponent } from '../../shared/rich-text/comment-composer.component';
import { PropertyMessagesService } from '../../core/property-messages.service';
import { ReceiptCameraService, ReceiptCaptureError } from '../../core/receipt-camera.service';
import { PropertyMessage } from '../../core/models';
import { resolveAssetUrl } from '../../core/asset-url.util';
import { apiErrorMessage, initials } from '../../shared/initials';
import { ImageViewerSheet } from '../../shared/sheets/image-viewer.sheet';

/**
 * A rental property's shared message thread with the business (crew and admins). Opened from a visit it shows that
 * visit's messages and tags new ones with it; "All" shows the whole property thread. Photos use the receipt camera.
 */
@Component({
  selector: 'app-property-messages',
  imports: [LucideAngularModule, DetailHeaderComponent, CommentComposerComponent, IonContent, IonFooter, IonRefresher, IonRefresherContent, IonSegment, IonSegmentButton, IonLabel, IonSpinner],
  template: `
    <app-detail-header [backHref]="backHref" title="Messages"></app-detail-header>
    <ion-content class="manila-list-content">
      <ion-refresher slot="fixed" (ionRefresh)="refresh($event)"><ion-refresher-content></ion-refresher-content></ion-refresher>

      @if (visitId) {
        <div class="manila-segment">
          <ion-segment [value]="scope()" (ionChange)="setScope($any($event).detail.value)">
            <ion-segment-button value="visit"><ion-label>This visit</ion-label></ion-segment-button>
            <ion-segment-button value="all"><ion-label>All messages</ion-label></ion-segment-button>
          </ion-segment>
        </div>
      }

      @if (loading()) {
        <div class="manila-state"><ion-spinner name="crescent"></ion-spinner></div>
      } @else if (error()) {
        <div class="manila-state">
          <div class="manila-state-icon"><i-lucide name="cloud-off" [size]="26"></i-lucide></div>
          <h2>Messages did not load</h2>
          <p>{{ error() }}</p>
        </div>
      } @else {
        <div class="manila-page-pad">
          @for (m of messages(); track m.id) {
            <div class="manila-comment">
              <span class="manila-avatar manila-avatar--sm">
                @if (m.author?.avatarUrl) { <img [src]="resolveAssetUrl(m.author!.avatarUrl)" alt="" /> } @else { {{ initials(m.author?.name) }} }
              </span>
              <div class="manila-row__text">
                <div>
                  <span class="t-body-strong">{{ m.author?.name || 'Someone' }}</span>
                  <span class="t-caption t-faint"> {{ when(m.createdAt) }}@if (scope() === 'all' && m.visit) { · {{ m.visit.label }} }@if (m.handledAt) { · Handled }</span>
                </div>
                @if (m.body) {
                  <div class="t-body t-rich" [innerHTML]="m.body"></div>
                }
                @if (m.photos.length) {
                  <div class="manila-comment__photos">
                    @for (p of m.photos; track p) {
                      <button type="button" class="manila-comment__photo" (click)="openPhoto(p)">
                        <img [src]="resolveAssetUrl(p)" alt="Photo from the message" />
                      </button>
                    }
                  </div>
                }
              </div>
            </div>
          } @empty {
            <div class="manila-state">
              <div class="manila-state-icon"><i-lucide name="message-square" [size]="26"></i-lucide></div>
              <h2>No messages yet</h2>
              <p>Something broken, missing or running low? Tell the business here.</p>
            </div>
          }
        </div>
      }
    </ion-content>
    <ion-footer>
      <app-comment-composer
        #composer
        [mentions]="{ clientId, context: 'property' }"
        [busy]="sending()"
        [photo]="true"
        [photoBusy]="uploading()"
        (send)="send($event)"
        (photoClick)="sendPhoto()"
      ></app-comment-composer>
    </ion-footer>
  `,
})
export class PropertyMessagesPage {
  private readonly service = inject(PropertyMessagesService);
  private readonly camera = inject(ReceiptCameraService);
  private readonly toasts = inject(ToastController);
  private readonly modals = inject(ModalController);
  private readonly params = inject(ActivatedRoute).snapshot;
  @ViewChild('composer') private composer?: CommentComposerComponent;

  readonly clientId = this.params.paramMap.get('clientId') ?? '';
  /** Opened from a visit: its messages, and new ones are tagged with it. */
  readonly visitId = this.params.queryParamMap.get('visitId');
  readonly backHref = this.visitId ? `/tabs/visits/${this.visitId}` : '/tabs/visits';
  readonly resolveAssetUrl = resolveAssetUrl;
  readonly initials = initials;

  readonly scope = signal<'visit' | 'all'>(this.visitId ? 'visit' : 'all');
  readonly messages = signal<PropertyMessage[]>([]);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly sending = signal(false);
  readonly uploading = signal(false);

  constructor() {
    void this.load();
  }

  setScope(scope: 'visit' | 'all'): void {
    this.scope.set(scope);
    void this.load();
  }

  async refresh(event: RefresherCustomEvent): Promise<void> {
    await this.load(false);
    await event.target.complete();
  }

  when(iso: string): string {
    return new Date(iso).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  }

  async send(html: string): Promise<void> {
    if (!html || this.sending()) return;
    // Keep the text in the box when it didn't send.
    if (await this.post({ body: html })) this.composer?.clear();
  }

  async openPhoto(path: string): Promise<void> {
    (document.activeElement as HTMLElement | null)?.blur();
    if (Capacitor.isNativePlatform()) {
      await Keyboard.hide();
    }
    const modal = await this.modals.create({
      component: ImageViewerSheet,
      componentProps: { src: resolveAssetUrl(path), alt: 'Photo from the message' },
    });
    await modal.present();
  }

  async sendPhoto(): Promise<void> {
    try {
      const shot = await this.camera.capture('prompt');
      if (!shot) return;
      this.uploading.set(true);
      const { url } = await firstValueFrom(this.service.uploadPhoto(this.clientId, shot.blob, shot.fileName));
      await this.post({ body: '', photos: [url] });
    } catch (err) {
      await this.toast(err instanceof ReceiptCaptureError ? err.message : `The photo did not send. ${serverMessage(err) ?? 'Try again.'}`);
    } finally {
      this.uploading.set(false);
    }
  }

  private async post(body: { body: string; photos?: string[] }): Promise<boolean> {
    this.sending.set(true);
    try {
      const m = await firstValueFrom(this.service.post(this.clientId, { ...body, visitId: this.visitId }));
      this.messages.update((list) => [...list, m]);
      return true;
    } catch (err) {
      await this.toast(serverMessage(err) ?? 'Your message did not send. Try again.');
      return false;
    } finally {
      this.sending.set(false);
    }
  }

  private async load(spinner = true): Promise<void> {
    if (spinner) this.loading.set(true);
    try {
      this.messages.set(await firstValueFrom(this.service.list(this.clientId, this.scope() === 'visit' ? this.visitId : null)));
      this.error.set(null);
    } catch (err) {
      // A server without messages yet (404) isn't the person's problem to fix: say so plainly.
      this.error.set((err as { status?: number })?.status === 404 ? 'Messages aren’t available yet. Try again later.' : apiErrorMessage(err, 'the messages'));
    } finally {
      this.loading.set(false);
    }
  }

  private async toast(message: string): Promise<void> {
    const t = await this.toasts.create({ message, duration: 2400, position: 'top' });
    await t.present();
  }
}

/** The API's reason (Nest sends { message: string | string[] }), so a failure says why. */
function serverMessage(err: unknown): string | null {
  const m = (err as { error?: { message?: string | string[] } })?.error?.message;
  if (Array.isArray(m)) return m.join(' ');
  return typeof m === 'string' && m.trim() ? m : null;
}

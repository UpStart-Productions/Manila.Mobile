import { Component, ViewChild, computed, inject, signal } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import { Keyboard } from '@capacitor/keyboard';
import { ActivatedRoute } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import {
  IonButton,
  IonContent,
  IonFooter,
  IonRefresher,
  IonRefresherContent,
  IonSpinner,
  ModalController,
  RefresherCustomEvent,
  ToastController,
  ViewWillEnter,
} from '@ionic/angular/standalone';
import { LucideAngularModule } from 'lucide-angular';
import { DetailHeaderComponent } from '../../shared/detail-header.component';
import { AvatarStackComponent } from '../../shared/avatar-stack.component';
import { CommentComposerComponent } from '../../shared/rich-text/comment-composer.component';
import { MenuItem } from '../../shared/sheets/menu-sheet.component';
import { PropertyMessagesService } from '../../core/property-messages.service';
import { ReceiptCameraService, ReceiptCaptureError } from '../../core/receipt-camera.service';
import { AuthService } from '../../core/auth.service';
import { PropertyTopicDetail } from '../../core/models';
import { resolveAssetUrl } from '../../core/asset-url.util';
import { apiErrorMessage, initials, personColor } from '../../shared/initials';
import { ImageViewerSheet } from '../../shared/sheets/image-viewer.sheet';
import { formatBusinessMoment } from '../../core/dates';

/**
 * One topic in a property's messages: its messages and a reply box. Type @ in a reply to bring someone in. Urgent topics
 * show a banner with Mark resolved; ••• marks a topic urgent or not. Photos use the receipt camera.
 */
@Component({
  selector: 'app-property-topic',
  imports: [LucideAngularModule, DetailHeaderComponent, AvatarStackComponent, CommentComposerComponent, IonContent, IonFooter, IonRefresher, IonRefresherContent, IonSpinner, IonButton],
  template: `
    <app-detail-header [backHref]="backHref" [title]="topic()?.title ?? 'Topic'" [menu]="menu()"></app-detail-header>
    <ion-content class="manila-list-content">
      <ion-refresher slot="fixed" (ionRefresh)="refresh($event)"><ion-refresher-content></ion-refresher-content></ion-refresher>

      @if (loading()) {
        <div class="manila-state"><ion-spinner name="crescent"></ion-spinner></div>
      } @else if (error()) {
        <div class="manila-state">
          <div class="manila-state-icon"><i-lucide name="cloud-off" [size]="26"></i-lucide></div>
          <h2>The topic did not load</h2>
          <p>{{ error() }}</p>
        </div>
      } @else if (topic(); as t) {
        @if (t.urgent) {
          <div class="manila-topic-banner" [class.is-resolved]="!!t.resolvedAt">
            <i-lucide [name]="t.resolvedAt ? 'check' : 'flag'" [size]="18"></i-lucide>
            <span>{{ t.resolvedAt ? 'Resolved' + (t.resolvedBy ? ' by ' + t.resolvedBy : '') : 'Urgent' }}</span>
            <ion-button size="small" [fill]="t.resolvedAt ? 'clear' : 'solid'" [color]="t.resolvedAt ? 'medium' : 'danger'" [disabled]="busy()" (click)="setResolved(!t.resolvedAt)">
              {{ t.resolvedAt ? 'Reopen' : 'Mark resolved' }}
            </ion-button>
          </div>
        }
        <div class="manila-page-pad">
          @if (t.visit) {
            <p class="t-caption t-faint">{{ t.visit.label }}</p>
          }
          @for (m of t.messages; track m.id) {
            <div class="manila-comment">
              <span class="manila-avatar manila-avatar--sm" [class]="m.author?.avatarUrl ? '' : color(m.author?.id)">
                @if (m.author?.avatarUrl) { <img [src]="resolveAssetUrl(m.author!.avatarUrl, 'sm')" alt="" loading="lazy" /> } @else { {{ initials(m.author?.name) }} }
              </span>
              <div class="manila-row__text">
                <div>
                  <span class="t-body-strong">{{ m.author?.name || 'Someone' }}</span>
                  <span class="t-caption t-faint"> {{ when(m.createdAt) }}</span>
                </div>
                @if (m.body) {
                  <div class="t-body t-rich" [innerHTML]="m.body"></div>
                }
                @if (m.photos.length) {
                  <div class="manila-comment__photos">
                    @for (p of m.photos; track p) {
                      <button type="button" class="manila-comment__photo" (click)="openPhoto(p)">
                        <img [src]="resolveAssetUrl(p, 'md')" alt="Photo from the message" loading="lazy" />
                      </button>
                    }
                  </div>
                }
              </div>
            </div>
          }
        </div>
      }
    </ion-content>
    <ion-footer>
      <app-comment-composer
        #composer
        [autofocus]="true"
        [mentions]="{ clientId, context: 'property' }"
        [busy]="sending()"
        [photo]="true"
        [photoBusy]="uploading()"
        (send)="send($event)"
        (photoClick)="sendPhoto()"
      >
        @if (people().length) {
          <app-avatar-stack composerEnd [people]="people()"></app-avatar-stack>
        }
      </app-comment-composer>
    </ion-footer>
  `,
})
export class PropertyTopicPage implements ViewWillEnter {
  private readonly service = inject(PropertyMessagesService);
  private readonly camera = inject(ReceiptCameraService);
  private readonly auth = inject(AuthService);
  private readonly toasts = inject(ToastController);
  private readonly modals = inject(ModalController);
  private readonly params = inject(ActivatedRoute).snapshot;
  @ViewChild('composer') private composer?: CommentComposerComponent;

  readonly clientId = this.params.paramMap.get('clientId') ?? '';
  readonly topicId = this.params.paramMap.get('topicId') ?? '';
  private readonly visitId = this.params.queryParamMap.get('visitId');
  readonly backHref = `/tabs/visits/properties/${this.clientId}/messages${this.visitId ? `?visitId=${this.visitId}` : ''}`;
  readonly resolveAssetUrl = resolveAssetUrl;
  readonly initials = initials;
  readonly color = personColor;

  readonly topic = signal<PropertyTopicDetail | null>(null);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly sending = signal(false);
  readonly uploading = signal(false);
  readonly busy = signal(false);

  /** Who else is in the topic (avatars beside send). */
  readonly people = computed(() => {
    const me = this.auth.currentUser()?.id;
    return (this.topic()?.participants ?? []).filter((p) => p.id !== me);
  });

  readonly menu = computed<MenuItem[]>(() => {
    const t = this.topic();
    if (!t) return [];
    return [
      t.urgent
        ? { label: 'Not urgent', icon: 'flag-off', handler: () => this.update({ urgent: false }) }
        : { label: 'Mark urgent', icon: 'flag', handler: () => this.update({ urgent: true }) },
    ];
  });

  private firstEnter = true;

  ionViewWillEnter(): void {
    if (this.firstEnter) {
      this.firstEnter = false;
      return;
    }
    void this.load(false);
  }

  constructor() {
    void this.load();
  }

  async refresh(event: RefresherCustomEvent): Promise<void> {
    await this.load(false);
    await event.target.complete();
  }

  when(iso: string): string {
    return formatBusinessMoment(iso, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  }

  setResolved(resolved: boolean): Promise<void> {
    return this.update({ resolved });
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

  private async update(body: { urgent?: boolean; resolved?: boolean }): Promise<void> {
    this.busy.set(true);
    try {
      this.topic.set(await firstValueFrom(this.service.update(this.clientId, this.topicId, body)));
    } catch (err) {
      await this.toast(serverMessage(err) ?? 'That did not work. Try again.');
    } finally {
      this.busy.set(false);
    }
  }

  private async post(body: { body: string; photos?: string[] }): Promise<boolean> {
    this.sending.set(true);
    try {
      await firstValueFrom(this.service.reply(this.clientId, this.topicId, body));
      // Reload: a reply can bring new people in.
      await this.load(false);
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
      this.topic.set(await firstValueFrom(this.service.topic(this.clientId, this.topicId)));
      this.error.set(null);
    } catch (err) {
      this.error.set((err as { status?: number })?.status === 404 ? 'This topic was deleted, or you’re not in it.' : apiErrorMessage(err, 'the topic'));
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

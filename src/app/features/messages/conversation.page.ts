import { Component, ViewChild, computed, inject, signal } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import { Keyboard } from '@capacitor/keyboard';
import { ActivatedRoute, Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import {
  AlertController,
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
import { CommentComposerComponent } from '../../shared/rich-text/comment-composer.component';
import { MenuItem } from '../../shared/sheets/menu-sheet.component';
import { MessagesService } from '../../core/messages.service';
import { PropertyMessagesService } from '../../core/property-messages.service';
import { ReceiptCameraService, ReceiptCaptureError } from '../../core/receipt-camera.service';
import { AuthService } from '../../core/auth.service';
import { ConversationDetail, ConversationMessage, PropertyPerson } from '../../core/models';
import { resolveAssetUrl } from '../../core/asset-url.util';
import { apiErrorMessage, initials, personColor } from '../../shared/initials';
import { ImageViewerSheet } from '../../shared/sheets/image-viewer.sheet';
import { formatBusinessMoment } from '../../core/dates';
import { serverMessage } from './server-message';
import { RecipientPanelComponent, RecipientPillComponent, keyboardDownFirst } from './recipient-picker.component';

/**
 * One conversation in Messages (same as the web app): a direct message, a service's thread or an older property topic.
 * Opened as /tabs/messages/:id, or as /tabs/messages/service/:visitId for a service (whose thread starts with its
 * first message; the person doing the service always hears about it). Edit and Delete sit after each message's time
 * (your own messages, edit within an hour; admins can delete any). "Seen by" shows under your latest message.
 * Urgent conversations show a banner with Mark resolved; ••• marks one urgent or not. @, or the pill beside the camera,
 * brings someone in (nobody is taken out).
 */
@Component({
  selector: 'app-conversation',
  imports: [LucideAngularModule, DetailHeaderComponent, RecipientPillComponent, RecipientPanelComponent, CommentComposerComponent, IonContent, IonFooter, IonRefresher, IonRefresherContent, IonSpinner, IonButton],
  template: `
    <app-detail-header [backHref]="backHref" [title]="title()" [menu]="menu()"></app-detail-header>
    <ion-content class="manila-list-content">
      <ion-refresher slot="fixed" (ionRefresh)="refresh($event)"><ion-refresher-content></ion-refresher-content></ion-refresher>

      @if (loading()) {
        <div class="manila-state"><ion-spinner name="crescent"></ion-spinner></div>
      } @else if (error()) {
        <div class="manila-state">
          <div class="manila-state-icon"><i-lucide name="cloud-off" [size]="26"></i-lucide></div>
          <h2>The conversation did not load</h2>
          <p>{{ error() }}</p>
        </div>
      } @else if (thread(); as t) {
        @if (t.urgent) {
          <div class="manila-topic-banner" [class.is-resolved]="!!t.resolvedAt">
            <i-lucide [name]="t.resolvedAt ? 'check' : 'flag'" [size]="18"></i-lucide>
            <span>{{ t.resolvedAt ? 'Resolved' + (t.resolvedBy ? ' by ' + t.resolvedBy : '') : 'Urgent' }}</span>
            <ion-button size="small" [fill]="t.resolvedAt ? 'clear' : 'solid'" [color]="t.resolvedAt ? 'medium' : 'danger'" [disabled]="busy()" (click)="update({ resolved: !t.resolvedAt })">
              {{ t.resolvedAt ? 'Reopen' : 'Mark resolved' }}
            </ion-button>
          </div>
        }
        <div class="manila-page-pad">
          @if (t.clientName) {
            <p class="t-caption t-faint">{{ t.clientName }}</p>
          }
          @for (m of t.messages; track m.id) {
            <div class="manila-comment">
              <span class="manila-avatar manila-avatar--sm" [class]="m.author?.avatarUrl ? '' : color(m.author?.id)">
                @if (m.author?.avatarUrl) { <img [src]="resolveAssetUrl(m.author!.avatarUrl, 'sm')" alt="" loading="lazy" /> } @else { {{ initials(m.author?.name) }} }
              </span>
              <div class="manila-row__text">
                <div class="manila-comment__meta">
                  <span class="t-body-strong">{{ m.author?.name || 'Someone' }}</span>
                  <span class="t-caption t-faint">{{ when(m.createdAt) }}@if (m.editedAt) { · edited }</span>
                  @if (m.canEdit && editing()?.id !== m.id) {
                    <button type="button" class="manila-inline-link" (click)="startEdit(m)">Edit</button>
                  }
                  @if (m.canEdit || isAdmin()) {
                    <button type="button" class="manila-inline-link" (click)="remove(m)">Delete</button>
                  }
                </div>
                @if (m.label) {
                  <span class="t-caption t-faint">{{ m.label }}</span>
                }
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
                @if (m.id === seen()?.messageId) {
                  <span class="t-caption t-faint">Seen by {{ seen()!.names }}</span>
                }
              </div>
            </div>
          }
        </div>
      } @else {
        <div class="manila-state">
          <div class="manila-state-icon"><i-lucide name="message-circle" [size]="26"></i-lucide></div>
          <h2>No messages about this service yet</h2>
        </div>
      }
    </ion-content>
    <ion-footer>
      <app-comment-composer
        #composer
        [mentions]="mentions()"
        [busy]="sending()"
        [photo]="!editing()"
        [photoBusy]="uploading()"
        [placeholder]="editing() ? 'Change your message' : thread() ? 'Reply. Type @ to bring someone in' : 'Write a message'"
        (send)="send($event)"
        (photoClick)="sendPhoto()"
        (focusin)="onComposerFocus($event)"
      >
        @if (editing()) {
          <div composerHead class="manila-composer-title manila-composer-title--row">
            <span>Editing your message</span>
            <button type="button" class="manila-inline-link" (click)="cancelEdit()">Cancel</button>
          </div>
        }
        <!-- Who's in it, and + to add someone (nobody is taken out). Same pill as New message. -->
        @if (thread()) {
          <app-recipient-pill composerTools [people]="people()" [open]="pickerOpen()" (toggle)="togglePicker()"></app-recipient-pill>
        }
        @if (thread()) {
          <app-recipient-panel
            composerPanel
            [people]="candidates()"
            [picked]="adding()"
            [locked]="inIt()"
            [open]="pickerOpen()"
            [loading]="loadingCandidates()"
            (change)="setAdding($event.person.id, $event.on)"
          ></app-recipient-panel>
        }
      </app-comment-composer>
    </ion-footer>
  `,
})
export class ConversationPage implements ViewWillEnter {
  private readonly service = inject(MessagesService);
  private readonly propertyMessages = inject(PropertyMessagesService);
  private readonly camera = inject(ReceiptCameraService);
  private readonly auth = inject(AuthService);
  private readonly toasts = inject(ToastController);
  private readonly alerts = inject(AlertController);
  private readonly modals = inject(ModalController);
  private readonly router = inject(Router);
  private readonly params = inject(ActivatedRoute).snapshot;
  @ViewChild('composer') private composer?: CommentComposerComponent;

  /** A conversation by id, or a service's thread (by its visit) that may not exist yet. */
  private readonly id = signal(this.params.paramMap.get('id'));
  readonly visitId = this.params.paramMap.get('visitId');
  /** For a service: its property (for @ and photos before the thread exists) and its name, from the service screen. */
  private readonly serviceClientId = this.params.queryParamMap.get('clientId');
  private readonly serviceTitle = this.params.queryParamMap.get('title');
  readonly backHref = this.visitId ? `/tabs/visits/${this.visitId}` : '/tabs/messages';

  readonly resolveAssetUrl = resolveAssetUrl;
  readonly initials = initials;
  readonly color = personColor;

  readonly thread = signal<ConversationDetail | null>(null);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly sending = signal(false);
  readonly uploading = signal(false);
  readonly busy = signal(false);
  readonly editing = signal<ConversationMessage | null>(null);

  readonly isAdmin = computed(() => this.auth.currentUser()?.role === 'ADMIN');
  readonly title = computed(() => this.thread()?.name ?? this.serviceTitle ?? 'Messages');
  private readonly clientId = computed(() => this.thread()?.clientId ?? this.serviceClientId);
  /** @ lists the property's people in a property conversation; a direct message has no @ list. */
  readonly mentions = computed(() => (this.clientId() ? { clientId: this.clientId(), context: 'property' as const } : {}));

  /** Who else is in it (avatars beside send). */
  readonly people = computed(() => {
    const me = this.auth.currentUser()?.id;
    return (this.thread()?.participants ?? []).filter((p) => p.id !== me);
  });

  /** Adding people: who can be in it, who's ticked to add, and whether the list is open. */
  readonly pickerOpen = signal(false);
  readonly candidates = signal<PropertyPerson[]>([]);
  readonly loadingCandidates = signal(false);
  readonly adding = signal<ReadonlySet<string>>(new Set());
  readonly inIt = computed<ReadonlySet<string>>(() => new Set((this.thread()?.participants ?? []).map((p) => p.id)));

  /** "Seen by" under your latest message: the others who opened it since. */
  readonly seen = computed(() => {
    const t = this.thread();
    const me = this.auth.currentUser()?.id;
    const last = t?.messages[t.messages.length - 1];
    if (!t || !last || !me || last.author?.id !== me) return null;
    const names = t.readers.filter((r) => r.person.id !== me && r.lastReadAt && r.lastReadAt >= last.createdAt).map((r) => r.person.name);
    return names.length ? { messageId: last.id, names: names.join(', ') } : null;
  });

  readonly menu = computed<MenuItem[]>(() => {
    const t = this.thread();
    if (!t) return [];
    return [
      t.urgent
        ? { label: 'Not urgent', icon: 'flag-off', handler: () => this.update({ urgent: false }) }
        : { label: 'Mark urgent', icon: 'flag', handler: () => this.update({ urgent: true }) },
    ];
  });

  private firstEnter = true;

  constructor() {
    void this.load();
  }

  ionViewWillEnter(): void {
    if (this.firstEnter) {
      this.firstEnter = false;
      return;
    }
    void this.load(false);
  }

  async refresh(event: RefresherCustomEvent): Promise<void> {
    await this.load(false);
    await event.target.complete();
  }

  when(iso: string): string {
    return formatBusinessMoment(iso, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  }

  async togglePicker(): Promise<void> {
    if (this.pickerOpen()) return this.closePicker();
    const t = this.thread();
    if (!t) return;
    // One thing at a time: the keyboard goes all the way down, then the list opens in its place.
    await keyboardDownFirst();
    this.pickerOpen.set(true);
    this.loadingCandidates.set(true);
    try {
      this.candidates.set(await firstValueFrom(this.service.conversationPeople(t.id)));
    } catch (err) {
      await this.toast(serverMessage(err) ?? 'The people did not load. Try again.');
    } finally {
      this.loadingCandidates.set(false);
    }
  }

  setAdding(id: string, on: boolean): void {
    const next = new Set(this.adding());
    if (on) next.add(id);
    else next.delete(id);
    this.adding.set(next);
  }

  /** Back to the text: close the list and add whoever was ticked. */
  async closePicker(): Promise<void> {
    this.pickerOpen.set(false);
    const t = this.thread();
    const ids = [...this.adding()].filter((id) => !this.inIt().has(id));
    this.adding.set(new Set());
    if (!t || !ids.length) return;
    try {
      this.thread.set(await firstValueFrom(this.service.addPeople(t.id, ids)));
    } catch (err) {
      await this.toast(serverMessage(err) ?? 'They were not added. Try again.');
    }
  }

  onComposerFocus(event: FocusEvent): void {
    if (this.pickerOpen() && (event.target as HTMLElement | null)?.closest('.ql-editor')) void this.closePicker();
  }

  startEdit(m: ConversationMessage): void {
    this.editing.set(m);
    this.composer?.load(m.body);
  }

  cancelEdit(): void {
    this.editing.set(null);
    this.composer?.clear();
  }

  async send(html: string): Promise<void> {
    if (!html || this.sending()) return;
    const editing = this.editing();
    // Keep the text in the box when it didn't send.
    const ok = editing ? await this.saveEdit(editing, html) : await this.post({ body: html });
    if (ok) this.composer?.clear();
  }

  async remove(m: ConversationMessage): Promise<void> {
    const t = this.thread();
    if (!t) return;
    const alert = await this.alerts.create({
      header: 'Delete this message?',
      message: t.messages.length === 1 ? 'It’s the only message, so the conversation goes too.' : undefined,
      buttons: [
        { text: 'Cancel', role: 'cancel' },
        {
          text: 'Delete',
          role: 'destructive',
          handler: async () => {
            try {
              const res = await firstValueFrom(this.service.deleteMessage(t.id, m.id));
              if (this.editing()?.id === m.id) this.cancelEdit();
              if (res.topicDeleted) {
                if (this.visitId) this.thread.set(null);
                else void this.router.navigateByUrl(this.backHref, { replaceUrl: true });
              } else {
                this.thread.set({ ...t, messages: t.messages.filter((x) => x.id !== m.id) });
              }
            } catch (err) {
              await this.toast(serverMessage(err) ?? 'That message could not be deleted.');
            }
          },
        },
      ],
    });
    await alert.present();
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
      // A property conversation keeps its photos with the property; a direct message, with Messages.
      const clientId = this.clientId();
      const { url } = await firstValueFrom(
        clientId ? this.propertyMessages.uploadPhoto(clientId, shot.blob, shot.fileName) : this.service.uploadPhoto(shot.blob, shot.fileName),
      );
      await this.post({ body: '', photos: [url] });
    } catch (err) {
      await this.toast(err instanceof ReceiptCaptureError ? err.message : `The photo did not send. ${serverMessage(err) ?? 'Try again.'}`);
    } finally {
      this.uploading.set(false);
    }
  }

  async update(body: { urgent?: boolean; resolved?: boolean }): Promise<void> {
    const t = this.thread();
    if (!t) return;
    this.busy.set(true);
    try {
      this.thread.set(await firstValueFrom(this.service.update(t.id, body)));
    } catch (err) {
      await this.toast(serverMessage(err) ?? 'That did not work. Try again.');
    } finally {
      this.busy.set(false);
    }
  }

  private async saveEdit(m: ConversationMessage, html: string): Promise<boolean> {
    const t = this.thread();
    if (!t) return false;
    this.sending.set(true);
    try {
      const updated = await firstValueFrom(this.service.editMessage(t.id, m.id, html));
      this.thread.set({ ...t, messages: t.messages.map((x) => (x.id === m.id ? updated : x)) });
      this.editing.set(null);
      return true;
    } catch (err) {
      await this.toast(serverMessage(err) ?? 'Your change did not save. Try again.');
      return false;
    } finally {
      this.sending.set(false);
    }
  }

  private async post(body: { body: string; photos?: string[] }): Promise<boolean> {
    this.sending.set(true);
    try {
      const id = this.thread()?.id ?? this.id();
      if (id) {
        await firstValueFrom(this.service.reply(id, body));
        // Reload: a reply can bring new people in.
        await this.load(false);
      } else if (this.visitId) {
        // A service's first message starts its thread.
        const t = await firstValueFrom(this.service.postToService(this.visitId, body));
        this.thread.set(t);
        this.id.set(t.id);
      }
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
      const id = this.id();
      if (id) {
        this.thread.set(await firstValueFrom(this.service.conversation(id)));
      } else if (this.visitId) {
        const { thread } = await firstValueFrom(this.service.serviceThread(this.visitId));
        this.thread.set(thread);
        if (thread) this.id.set(thread.id);
      }
      this.error.set(null);
      // Opening it marked it read.
      void this.service.refreshUnread();
    } catch (err) {
      this.error.set((err as { status?: number })?.status === 404 ? 'This conversation was deleted, or you’re not in it.' : apiErrorMessage(err, 'the conversation'));
    } finally {
      this.loading.set(false);
    }
  }

  private async toast(message: string): Promise<void> {
    const t = await this.toasts.create({ message, duration: 2400, position: 'top' });
    await t.present();
  }
}

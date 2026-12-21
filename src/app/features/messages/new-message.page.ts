import { Component, ViewChild, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { IonContent, IonFooter } from '@ionic/angular/standalone';
import { LucideAngularModule } from 'lucide-angular';
import { DetailHeaderComponent } from '../../shared/detail-header.component';
import { CommentComposerComponent } from '../../shared/rich-text/comment-composer.component';
import { MessagesService } from '../../core/messages.service';
import { AuthService } from '../../core/auth.service';
import { ReceiptCameraService, ReceiptCaptureError } from '../../core/receipt-camera.service';
import { ConversationDetail, PropertyPerson } from '../../core/models';
import { resolveAssetUrl } from '../../core/asset-url.util';
import { formatBusinessMoment } from '../../core/dates';
import { initials, personColor } from '../../shared/initials';
import { serverMessage } from './server-message';
import { RecipientPanelComponent, RecipientPillComponent, keyboardDownFirst } from './recipient-picker.component';

/**
 * New message: write, and pick who it's to with the pill beside the camera.
 * Tapping it grows the composer into a list of everyone you can message, with checkboxes; tapping back into the message closes it,
 * and the pill then shows the people picked, always with +. @mentioning someone also sends it to them. Messaging
 * the same people again continues that conversation, so its earlier messages show above.
 */
@Component({
  selector: 'app-new-message',
  imports: [LucideAngularModule, DetailHeaderComponent, CommentComposerComponent, RecipientPillComponent, RecipientPanelComponent, IonContent, IonFooter],
  template: `
    <app-detail-header backHref="/tabs/messages" [title]="title()"></app-detail-header>
    <ion-content class="manila-list-content">
      @if (existing(); as t) {
        <div class="manila-page-pad">
          @for (m of t.messages; track m.id) {
            <div class="manila-comment">
              <span class="manila-avatar manila-avatar--sm" [class]="m.author?.avatarUrl ? '' : color(m.author?.id)">
                @if (m.author?.avatarUrl) { <img [src]="resolveAssetUrl(m.author!.avatarUrl, 'sm')" alt="" loading="lazy" /> } @else { {{ initials(m.author?.name) }} }
              </span>
              <div class="manila-row__text">
                <div class="manila-comment__meta">
                  <span class="t-body-strong">{{ m.author?.name || 'Someone' }}</span>
                  <span class="t-caption t-faint">{{ when(m.createdAt) }}</span>
                </div>
                @if (m.body) { <div class="t-body t-rich" [innerHTML]="m.body"></div> }
                @if (m.photos.length) {
                  <div class="manila-comment__photos">
                    @for (p of m.photos; track p) {
                      <span class="manila-comment__photo"><img [src]="resolveAssetUrl(p, 'md')" alt="Photo from the message" loading="lazy" /></span>
                    }
                  </div>
                }
              </div>
            </div>
          }
        </div>
      } @else {
        <div class="manila-state">
          <div class="manila-state-icon"><i-lucide name="message-circle" [size]="26"></i-lucide></div>
          <h2>New message</h2>
        </div>
      }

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
    <ion-footer>
      <app-comment-composer
        #composer
        [mentions]="{}"
        [busy]="saving()"
        [photo]="true"
        [photoBusy]="uploading()"
        placeholder="Write a message. Type @ to add someone"
        (send)="send($event)"
        (photoClick)="addPhoto()"
        (focusin)="onComposerFocus($event)"
      >
        <app-recipient-pill composerTools [people]="to()" [open]="open()" (toggle)="toggle()"></app-recipient-pill>
        <app-recipient-panel
          composerPanel
          [people]="people()"
          [picked]="picked()"
          [open]="open()"
          [loading]="loadingPeople()"
          (change)="setPicked($event.person, $event.on)"
        ></app-recipient-panel>
      </app-comment-composer>
    </ion-footer>
  `,
})
export class NewMessagePage {
  private readonly service = inject(MessagesService);
  private readonly auth = inject(AuthService);
  private readonly camera = inject(ReceiptCameraService);
  private readonly router = inject(Router);
  @ViewChild('composer') private composer?: CommentComposerComponent;

  readonly resolveAssetUrl = resolveAssetUrl;
  readonly initials = initials;
  readonly color = personColor;

  readonly people = signal<PropertyPerson[]>([]);
  readonly loadingPeople = signal(true);
  readonly to = signal<PropertyPerson[]>([]);
  readonly open = signal(false);
  readonly photos = signal<string[]>([]);
  readonly saving = signal(false);
  readonly uploading = signal(false);
  readonly error = signal<string | null>(null);
  /** The conversation you already have with exactly these people (its messages show above). */
  readonly existing = signal<ConversationDetail | null>(null);
  private directIds: { id: string; people: string }[] | null = null;
  private lookup = 0;

  readonly picked = computed(() => new Set(this.to().map((p) => p.id)));
  readonly title = computed(() => (this.to().length ? this.to().map((p) => p.name.split(' ')[0]).join(', ') : 'New message'));

  constructor() {
    void this.loadPeople();
  }

  async toggle(): Promise<void> {
    if (this.open()) return this.close();
    // One thing at a time: the keyboard goes all the way down, then the list opens in its place.
    await keyboardDownFirst();
    this.open.set(true);
  }

  close(): void {
    this.open.set(false);
  }

  /** Back in the text: the keyboard returns and the list closes. */
  onComposerFocus(event: FocusEvent): void {
    if ((event.target as HTMLElement | null)?.closest('.ql-editor')) this.open.set(false);
  }

  setPicked(person: PropertyPerson, on: boolean): void {
    this.to.update((list) => (on ? (list.some((p) => p.id === person.id) ? list : [...list, person]) : list.filter((p) => p.id !== person.id)));
    this.error.set(null);
    void this.findExisting();
  }

  when(iso: string): string {
    return formatBusinessMoment(iso, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  }

  async addPhoto(): Promise<void> {
    try {
      const shot = await this.camera.capture('prompt');
      if (!shot) return;
      this.uploading.set(true);
      const { url } = await firstValueFrom(this.service.uploadPhoto(shot.blob, shot.fileName));
      this.photos.update((list) => [...list, url].slice(0, 6));
    } catch (err) {
      this.error.set(err instanceof ReceiptCaptureError ? err.message : `The photo did not upload. ${serverMessage(err) ?? 'Try again.'}`);
    } finally {
      this.uploading.set(false);
    }
  }

  async send(body: string): Promise<void> {
    if (this.saving()) return;
    // @mentioning someone sends it to them too.
    const userIds = [...new Set([...this.to().map((p) => p.id), ...mentionedUserIds(body)])].filter((id) => id !== this.auth.currentUser()?.id);
    if (!userIds.length) {
      this.error.set('Pick who to message, or type @ and their name.');
      void this.toggle();
      return;
    }
    this.saving.set(true);
    this.error.set(null);
    try {
      const c = await firstValueFrom(this.service.startDirect({ userIds, body, photos: this.photos() }));
      this.composer?.clear();
      await this.router.navigate(['/tabs/messages', c.id], { replaceUrl: true });
    } catch (err) {
      this.error.set(serverMessage(err) ?? 'Your message did not send. Try again.');
    } finally {
      this.saving.set(false);
    }
  }

  private async loadPeople(): Promise<void> {
    try {
      this.people.set(await firstValueFrom(this.service.people()));
    } catch (err) {
      this.error.set(serverMessage(err) ?? 'The people did not load. Try again.');
    } finally {
      this.loadingPeople.set(false);
    }
  }

  /** Show the conversation you already have with exactly the people picked. */
  private async findExisting(): Promise<void> {
    const n = ++this.lookup;
    const me = this.auth.currentUser()?.id;
    const ids = this.to().map((p) => p.id);
    if (!ids.length || !me) {
      this.existing.set(null);
      return;
    }
    try {
      this.directIds ??= (await firstValueFrom(this.service.list()))
        .filter((c) => c.kind === 'direct')
        .map((c) => ({ id: c.id, people: key(c.participants.map((p) => p.id)) }));
      const match = this.directIds.find((c) => c.people === key([me, ...ids]));
      const detail = match ? await firstValueFrom(this.service.conversation(match.id)) : null;
      if (n === this.lookup) this.existing.set(detail);
    } catch {
      if (n === this.lookup) this.existing.set(null);
    }
  }
}

function key(ids: string[]): string {
  return [...new Set(ids)].sort().join(',');
}

/** People @mentioned in the message (their logins), from the mention spans the editor writes. */
function mentionedUserIds(html: string): string[] {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  return Array.from(doc.querySelectorAll('.mention[data-mention-type="user"]')).map((el) => el.getAttribute('data-id') ?? '').filter(Boolean);
}

import { Component, EventEmitter, Input, Output } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import { Keyboard } from '@capacitor/keyboard';
import { IonCheckbox } from '@ionic/angular/standalone';
import { LucideAngularModule } from 'lucide-angular';
import { PropertyPerson } from '../../core/models';
import { resolveAssetUrl } from '../../core/asset-url.util';
import { initials, personColor } from '../../shared/initials';

/**
 * Who a message is to, as a pill beside the composer's camera (put composerTools on it): + and a person icon, then the
 * people's overlapping avatars, always with + to add more. Same place and shape on New message and in a conversation.
 */
@Component({
  selector: 'app-recipient-pill',
  imports: [LucideAngularModule],
  template: `
    <button
      type="button"
      class="manila-recipient-pill"
      [class.is-open]="open"
      [attr.aria-expanded]="open"
      [attr.aria-label]="label()"
      (mousedown)="$event.preventDefault()"
      (click)="toggle.emit()"
    >
      <i-lucide name="plus" [size]="20"></i-lucide>
      @if (people.length) {
        <span class="manila-avatar-stack">
          @for (p of people.slice(0, 3); track p.id) {
            <span class="manila-avatar" [class]="p.avatarUrl ? '' : color(p.id)">
              @if (p.avatarUrl) { <img [src]="resolveAssetUrl(p.avatarUrl, 'sm')" alt="" loading="lazy" /> } @else { {{ initials(p.name) }} }
            </span>
          }
          @if (people.length > 3) { <span class="manila-avatar manila-avatar--more">+{{ people.length - 3 }}</span> }
        </span>
      } @else {
        <i-lucide name="user" [size]="22"></i-lucide>
      }
    </button>
  `,
})
export class RecipientPillComponent {
  /** The people it's to (in a conversation: everyone else in it). */
  @Input() people: PropertyPerson[] = [];
  @Input() open = false;
  @Output() readonly toggle = new EventEmitter<void>();

  readonly resolveAssetUrl = resolveAssetUrl;
  readonly initials = initials;
  readonly color = personColor;

  label(): string {
    return this.people.length ? `With ${this.people.map((p) => p.name).join(', ')}. Add someone` : 'Pick who to message';
  }
}

/**
 * The people list that grows out of the composer when the pill is tapped (put composerPanel on it): everyone who can be
 * on the message, with a checkbox each. Locked people (already in a conversation) stay ticked and can't be taken out.
 * No header or Done: tapping back into the message closes it.
 */
@Component({
  selector: 'app-recipient-panel',
  imports: [IonCheckbox],
  host: { class: 'manila-recipient-panel', '[class.is-open]': 'open' },
  template: `
    @if (loading) {
      <p class="t-caption t-faint">Loading…</p>
    } @else if (!people.length) {
      <p class="t-caption t-faint">Nobody else can be added.</p>
    }
    @for (p of people; track p.id) {
      <label class="manila-row">
        <span class="manila-avatar" [class]="p.avatarUrl ? '' : color(p.id)">
          @if (p.avatarUrl) { <img [src]="resolveAssetUrl(p.avatarUrl, 'sm')" alt="" loading="lazy" /> } @else { {{ initials(p.name) }} }
        </span>
        <span class="manila-row__text">
          <span class="manila-row__title">{{ p.name }}</span>
          <span class="manila-row__sub">{{ locked.has(p.id) ? 'In this conversation' : p.role }}</span>
        </span>
        <ion-checkbox
          [checked]="locked.has(p.id) || picked.has(p.id)"
          [disabled]="locked.has(p.id)"
          [attr.aria-label]="p.name"
          (ionChange)="change.emit({ person: p, on: $any($event).detail.checked })"
        ></ion-checkbox>
      </label>
    }
  `,
})
export class RecipientPanelComponent {
  @Input() people: PropertyPerson[] = [];
  @Input() picked: ReadonlySet<string> = new Set();
  @Input() locked: ReadonlySet<string> = new Set();
  @Input() open = false;
  @Input() loading = false;
  @Output() readonly change = new EventEmitter<{ person: PropertyPerson; on: boolean }>();

  readonly resolveAssetUrl = resolveAssetUrl;
  readonly initials = initials;
  readonly color = personColor;
}

/**
 * Before the people list opens: put the keyboard away and wait until it is fully down, so the two never move at once
 * (opening both together made the composer jump). No keyboard up: returns at once.
 */
export async function keyboardDownFirst(): Promise<void> {
  const active = document.activeElement as HTMLElement | null;
  const typing = !!active?.closest('.ql-editor, input, textarea');
  active?.blur();
  if (!typing || !Capacitor.isNativePlatform()) return;
  await new Promise<void>((resolve) => {
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      void handle.then((h) => h.remove());
      resolve();
    };
    const handle = Keyboard.addListener('keyboardDidHide', finish);
    // Some phones never send the event when the keyboard was already going down.
    setTimeout(finish, 700);
    void Keyboard.hide().catch(finish);
  });
}

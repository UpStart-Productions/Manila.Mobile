import { Component, Input, inject } from '@angular/core';
import { IonButton, IonButtons, IonContent, IonHeader, IonTitle, IonToolbar, ModalController } from '@ionic/angular/standalone';
import { LucideAngularModule } from 'lucide-angular';

/** Slack-style frequent row, then a fuller grid (no OS emoji keyboard — in-app picker only). */
const FREQUENT = ['👍', '❤️', '😂', '🎉', '👀', '🙌', '✅', '🔥'] as const;

const MORE = [
  '👎',
  '😮',
  '😢',
  '💯',
  '🙏',
  '😊',
  '🤔',
  '👏',
  '😍',
  '🤝',
  '⭐',
  '💪',
  '🎯',
  '✨',
  '🚀',
  '➕',
] as const;

/** Pull one emoji character from typed text (keyboard path; kept for tests). */
export function firstEmoji(text: string): string | null {
  const m = text.match(/\p{Extended_Pictographic}/u);
  return m?.[0] ?? null;
}

/**
 * In-app reaction picker (Slack mobile: frequent row on long-press, then full picker).
 * Uses a fixed-height bottom sheet like our other pickers — auto-height modals collapse when the body is ion-content.
 */
@Component({
  selector: 'app-emoji-pick-sheet',
  imports: [LucideAngularModule, IonHeader, IonToolbar, IonButtons, IonButton, IonTitle, IonContent],
  template: `
    <ion-header class="manila-surface">
      <ion-toolbar>
        <ion-buttons slot="start">
          <ion-button (click)="close()" aria-label="Close"><i-lucide name="x" [size]="24"></i-lucide></ion-button>
        </ion-buttons>
        <ion-title>{{ title }}</ion-title>
      </ion-toolbar>
    </ion-header>
    <ion-content class="manila-surface">
      <p class="t-secondary t-muted emoji-pick__hint">Tap a reaction</p>
      <div class="emoji-pick__strip" aria-label="Frequent reactions">
        @for (e of frequent; track e) {
          <button type="button" class="emoji-pick__emoji" (click)="choose(e)">{{ e }}</button>
        }
      </div>
      <div class="manila-section-head">More</div>
      <div class="emoji-pick__grid manila-page-pad">
        @for (e of more; track e) {
          <button type="button" class="emoji-pick__emoji" (click)="choose(e)">{{ e }}</button>
        }
      </div>
    </ion-content>
  `,
  styles: `
    .emoji-pick__hint {
      margin: var(--space-4) var(--space-5) var(--space-2);
    }

    /* Horizontal “frequent” strip like Slack’s long-press menu. */
    .emoji-pick__strip {
      display: flex;
      gap: var(--space-2);
      padding: 0 var(--space-5) var(--space-4);
      overflow-x: auto;
      -webkit-overflow-scrolling: touch;
    }

    .emoji-pick__grid {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-2);
      padding-bottom: calc(var(--space-6) + var(--ion-safe-area-bottom, 0px));
    }

    .emoji-pick__emoji {
      flex: none;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      min-width: var(--size-touch);
      min-height: var(--size-touch);
      padding: var(--space-2);
      border: 0;
      border-radius: var(--radius-md);
      background: var(--manila-surface-muted);
      font: var(--t-title);
      line-height: 1;
      -webkit-tap-highlight-color: transparent;
    }

    .emoji-pick__emoji:active {
      background: var(--manila-border);
    }
  `,
})
export class EmojiPickSheetComponent {
  @Input() title = 'React';
  private readonly modals = inject(ModalController);
  readonly frequent = FREQUENT;
  readonly more = MORE;

  choose(emoji: string): void {
    void this.modals.dismiss(emoji, 'select');
  }

  close(): void {
    void this.modals.dismiss(undefined, 'cancel');
  }
}
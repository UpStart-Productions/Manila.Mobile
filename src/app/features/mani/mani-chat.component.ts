import { AfterViewChecked, AfterViewInit, Component, ElementRef, EventEmitter, Input, OnInit, Output, ViewChild, computed } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  IonHeader,
  IonToolbar,
  IonTitle,
  IonButtons,
  IonButton,
  IonContent,
  IonFooter,
  IonSpinner,
  ModalController,
} from '@ionic/angular/standalone';
import { LucideAngularModule } from 'lucide-angular';
import { ManiService } from '../../core/mani.service';
import { AuthService } from '../../core/auth.service';
import { miniMarkdown } from '../../shared/mini-markdown';
import { ManiAnimatedComponent } from '../../shared/mani-animated.component';

const STARTERS = ['What is due this week?', 'Which projects are behind?', 'How do I invoice an account?'];

/** Mani chat, opened from the round button in the tab bar. */
@Component({
  selector: 'app-mani-chat',
  templateUrl: 'mani-chat.component.html',
  styleUrls: ['mani-chat.component.scss'],
  imports: [ManiAnimatedComponent, 
    FormsModule,
    LucideAngularModule,
    IonHeader,
    IonToolbar,
    IonTitle,
    IonButtons,
    IonButton,
    IonContent,
    IonFooter,
    IonSpinner,
  ],
  host: { class: 'mani-chat-page' },
})
export class ManiChatComponent implements OnInit, AfterViewInit, AfterViewChecked {
  /** Title of the screen Mani was opened from, sent as context. */
  @Input() pageTitle = 'Manila mobile';
  /** Sent right away when set (e.g. "Ask Mani about …" from search). */
  @Input() initialPrompt?: string;
  /** Nested in search (same modal): back and done are handled by the host. */
  @Input() embedded = false;
  @Output() readonly hostClose = new EventEmitter<void>();
  @Output() readonly hostBack = new EventEmitter<void>();

  @ViewChild(IonContent) private content?: IonContent;
  @ViewChild('composerField') private composerField?: ElementRef<HTMLTextAreaElement>;

  @Input() draft = '';
  readonly starters = STARTERS;
  readonly messages = this.mani.messages;
  readonly thinking = this.mani.thinking;
  readonly firstName = computed(() => this.auth.currentUser()?.firstName || null);
  private lastCount = -1;

  constructor(
    private readonly mani: ManiService,
    private readonly auth: AuthService,
    private readonly modal: ModalController,
  ) {}

  ngOnInit(): void {
    if (this.initialPrompt?.trim()) void this.send(this.initialPrompt);
  }

  ngAfterViewInit(): void {
    requestAnimationFrame(() => {
      this.growComposer();
      this.focusComposer();
    });
  }

  html(text: string): string {
    return miniMarkdown(text);
  }

  ngAfterViewChecked(): void {
    const count = this.messages().length + (this.thinking() ? 1 : 0);
    if (count !== this.lastCount) {
      this.lastCount = count;
      if (count > 0) void this.content?.scrollToBottom(250);
    }
  }

  async send(text = this.draft): Promise<void> {
    if (!text.trim() || this.thinking()) return;
    this.draft = '';
    await this.mani.ask(text, this.pageTitle);
  }

  /** Grow the composer like quick-add task name (stays one search-box height until it wraps). */
  growComposer(): void {
    const el = this.composerField?.nativeElement;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  }

  /** Focus when the sheet opens (search → Ask Mani does not route, so ionViewDidEnter does not run). */
  private focusComposer(): void {
    const tryFocus = (left: number) => {
      const el = this.composerField?.nativeElement;
      if (el) el.focus({ preventScroll: true });
      if (document.activeElement !== el && left > 0) requestAnimationFrame(() => tryFocus(left - 1));
    };
    tryFocus(40);
  }

  confirm(mi: number, ai: number): void {
    void this.mani.runAction(mi, ai);
  }

  dismiss(mi: number, ai: number): void {
    this.mani.dismissAction(mi, ai);
  }

  newChat(): void {
    this.mani.clear();
  }

  close(): void {
    if (this.embedded) this.hostClose.emit();
    else void this.modal.dismiss();
  }

  back(): void {
    this.hostBack.emit();
  }
}

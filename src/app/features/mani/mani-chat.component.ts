import { AfterViewChecked, Component, ElementRef, Input, OnInit, ViewChild, computed } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  IonHeader,
  IonToolbar,
  IonTitle,
  IonButtons,
  IonButton,
  IonContent,
  IonFooter,
  IonTextarea,
  IonSpinner,
  ModalController,
} from '@ionic/angular/standalone';
import { LucideAngularModule } from 'lucide-angular';
import { ManiService } from '../../core/mani.service';
import { AuthService } from '../../core/auth.service';
import { miniMarkdown } from '../../shared/mini-markdown';

const STARTERS = ['What is due this week?', 'Which projects are behind?', 'How do I invoice an account?'];

/** Mani chat, opened from the round button in the tab bar. */
@Component({
  selector: 'app-mani-chat',
  templateUrl: 'mani-chat.component.html',
  styleUrls: ['mani-chat.component.scss'],
  imports: [
    FormsModule,
    LucideAngularModule,
    IonHeader,
    IonToolbar,
    IonTitle,
    IonButtons,
    IonButton,
    IonContent,
    IonFooter,
    IonTextarea,
    IonSpinner,
  ],
})
export class ManiChatComponent implements OnInit, AfterViewChecked {
  /** Title of the screen Mani was opened from, sent as context. */
  @Input() pageTitle = 'Manila mobile';
  /** Sent right away when set (e.g. "Ask Mani about …" from search). */
  @Input() initialPrompt?: string;

  @ViewChild(IonContent) private content?: IonContent;
  @ViewChild('composer', { read: ElementRef }) private composer?: ElementRef<HTMLElement>;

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

  html(text: string): string {
    return miniMarkdown(text);
  }

  ngAfterViewChecked(): void {
    const count = this.messages().length + (this.thinking() ? 1 : 0);
    if (count !== this.lastCount) {
      this.lastCount = count;
      void this.content?.scrollToBottom(this.lastCount <= 0 ? 0 : 250);
    }
  }

  async send(text = this.draft): Promise<void> {
    if (!text.trim() || this.thinking()) return;
    this.draft = '';
    await this.mani.ask(text, this.pageTitle);
  }

  onKeydown(event: KeyboardEvent): void {
    // Enter sends; Shift+Enter makes a new line (hardware keyboards and the browser).
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      void this.send();
    }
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
    void this.modal.dismiss();
  }
}

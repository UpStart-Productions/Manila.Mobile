import { Component, ElementRef, Input, OnDestroy, ViewChild, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { Subject, Subscription, debounceTime, distinctUntilChanged, switchMap, of, catchError, tap } from 'rxjs';
import {
  IonHeader,
  IonTitle,
  IonToolbar,
  IonContent,
  IonButtons,
  IonButton,
  ModalController,
  ToastController,
  ViewDidEnter,
} from '@ionic/angular/standalone';
import { LucideAngularModule } from 'lucide-angular';
import { SearchService } from '../../core/search.service';
import { SearchResultGroup, SearchResultItem } from '../../core/models';
import { RECORD_ICONS, routeForRecord } from '../../core/record-links';
import { PeopleSheetService } from '../../shared/sheets/people-sheet.service';
import { TimeEntriesService } from '../../core/time-entries.service';
import { firstValueFrom } from 'rxjs';
import { ManiChatComponent } from '../mani/mani-chat.component';

/** App-wide search: recents before typing, grouped live results, quick actions and "Ask Mani". */
@Component({
  selector: 'app-search',
  templateUrl: 'search.page.html',
  styleUrls: ['search.page.scss'],
  imports: [FormsModule, LucideAngularModule, IonHeader, IonToolbar, IonTitle, IonContent, IonButtons, IonButton, ManiChatComponent],
})
export class SearchPage implements ViewDidEnter, OnDestroy {
  @Input() initialQuery = '';
  @ViewChild('searchInput') private searchInput?: ElementRef<HTMLInputElement>;

  private readonly searchService = inject(SearchService);
  private readonly modal = inject(ModalController);
  private readonly peopleSheets = inject(PeopleSheetService);
  private readonly router = inject(Router);
  private readonly timeEntries = inject(TimeEntriesService);
  private readonly toasts = inject(ToastController);

  readonly icons = RECORD_ICONS;
  readonly query = signal('');
  readonly groups = signal<SearchResultGroup[]>([]);
  readonly loading = signal(false);
  readonly failed = signal(false);
  readonly recents = signal<string[]>(this.searchService.recentQueries());
  readonly opened = signal<SearchResultItem[]>(this.searchService.recentlyOpened());
  readonly pane = signal<'search' | 'mani'>('search');
  readonly maniPrompt = signal<string | undefined>(undefined);

  private readonly input$ = new Subject<string>();
  private readonly sub: Subscription;

  constructor() {
    this.sub = this.input$
      .pipe(
        debounceTime(200),
        distinctUntilChanged(),
        tap((q) => {
          this.failed.set(false);
          this.loading.set(q.trim().length >= 2);
          if (q.trim().length < 2) this.groups.set([]);
        }),
        switchMap((q) =>
          q.trim().length < 2
            ? of(null)
            : this.searchService.search(q.trim()).pipe(
                catchError(() => {
                  this.failed.set(true);
                  return of({ groups: [] });
                }),
              ),
        ),
      )
      .subscribe((res) => {
        this.loading.set(false);
        if (res) this.groups.set(res.groups);
      });
  }

  ionViewDidEnter(): void {
    if (this.pane() !== 'search') return;
    if (this.initialQuery) this.onInput(this.initialQuery);
    // One focus pass when the modal is on screen — no stand-in before present (overlays.service.ts).
    requestAnimationFrame(() => this.focusSearchField());
  }

  private focusSearchField(): void {
    this.searchInput?.nativeElement?.focus({ preventScroll: true });
  }

  ngOnDestroy(): void {
    this.sub.unsubscribe();
  }

  onInput(value: string): void {
    this.query.set(value);
    this.input$.next(value);
  }

  useRecent(q: string): void {
    this.onInput(q);
  }

  email(item: SearchResultItem): string | null {
    return item.detail.match(/[^\s@,]+@[^\s@,]+\.[^\s@,]+/)?.[0] ?? null;
  }

  async open(item: SearchResultItem): Promise<void> {
    this.searchService.rememberQuery(this.query());
    this.searchService.rememberOpened(item);
    if (item.type === 'contact') {
      await this.modal.dismiss();
      await this.peopleSheets.open(item.id);
      return;
    }
    const route = routeForRecord(item);
    await this.modal.dismiss();
    if (!route) {
      await this.toast('That record is not in the app yet.');
      return;
    }
    await this.router.navigate(route);
  }

  async startTimer(item: SearchResultItem, event: Event): Promise<void> {
    event.stopPropagation();
    try {
      await firstValueFrom(this.timeEntries.start({ projectId: item.id }));
      await this.toast(`Timer started on ${item.label}.`);
      await this.modal.dismiss();
      await this.router.navigate(['/tabs/time']);
    } catch (err) {
      const msg = (err as { error?: { message?: string } })?.error?.message;
      await this.toast(msg ?? 'The timer did not start.', true);
    }
  }

  /** Same modal: swap search UI for Mani (no dismiss + second modal). */
  askMani(): void {
    const q = this.query().trim();
    if (q) this.searchService.rememberQuery(q);
    this.maniPrompt.set(q || undefined);
    this.pane.set('mani');
  }

  showSearch(): void {
    this.pane.set('search');
    this.maniPrompt.set(undefined);
    requestAnimationFrame(() => this.focusSearchField());
  }

  clearRecents(): void {
    this.searchService.clearRecents();
    this.recents.set([]);
    this.opened.set([]);
  }

  close(): void {
    void this.modal.dismiss();
  }

  private async toast(message: string, error = false): Promise<void> {
    const t = await this.toasts.create({ message, duration: 2200, position: 'top', color: error ? 'danger' : undefined });
    await t.present();
  }
}

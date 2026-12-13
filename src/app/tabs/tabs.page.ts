import {
  AfterViewInit,
  Component,
  ElementRef,
  OnDestroy,
  OnInit,
  ViewChild,
  computed,
  inject,
  signal,
} from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { filter, Subscription } from 'rxjs';
import { IonTabs, IonTabBar, IonTabButton } from '@ionic/angular/standalone';
import { LucideAngularModule } from 'lucide-angular';
import { Capacitor, type PluginListenerHandle } from '@capacitor/core';
import { Keyboard } from '@capacitor/keyboard';
import { OverlaysService } from '../core/overlays.service';
import { TimerService } from '../core/timer.service';
import { openTabRoot } from '../core/nav';
import { AuthService } from '../core/auth.service';
import { shellFor, type Shell } from '../core/shell';

interface TabDef {
  id: string;
  label: string;
  icon: string;
}

@Component({
  selector: 'app-tabs',
  templateUrl: 'tabs.page.html',
  styleUrls: ['tabs.page.scss'],
  imports: [IonTabs, IonTabBar, IonTabButton, LucideAngularModule],
})
export class TabsPage implements OnInit, AfterViewInit, OnDestroy {
  private readonly router = inject(Router);
  private readonly overlays = inject(OverlaysService);
  readonly timer = inject(TimerService);

  @ViewChild('tabBarTrack', { read: ElementRef }) private tabBarTrackRef?: ElementRef<HTMLElement>;

  private readonly auth = inject(AuthService);

  /** Each shell's tabs (core/shell.ts). Crew get only what they need for their visits. */
  private static readonly TABS: Record<Shell, TabDef[]> = {
    full: [
      { id: 'home', label: 'Home', icon: 'house' },
      { id: 'accounts', label: 'Accounts', icon: 'building-2' },
      { id: 'tasks', label: 'Tasks', icon: 'list-checks' },
      { id: 'time', label: 'Time', icon: 'timer' },
      { id: 'money', label: 'Money', icon: 'wallet' },
      { id: 'more', label: 'More', icon: 'menu' },
    ],
    crew: [
      { id: 'visits', label: 'Services', icon: 'calendar-check' },
      { id: 'time', label: 'Time', icon: 'timer' },
      { id: 'invoices', label: 'Invoices', icon: 'receipt' },
      { id: 'me', label: 'Me', icon: 'user-round' },
    ],
  };

  readonly tabsList = computed(() => TabsPage.TABS[shellFor(this.auth.currentUser())]);

  /** The current shell's tabs. */
  get tabs(): TabDef[] {
    return this.tabsList();
  }

  readonly highlightTransform = signal('translate(0px, 0px)');
  readonly highlightVisible = signal(false);
  readonly highlightAnimate = signal(false);
  readonly keyboardOpen = signal(false);
  /** Drill-in routes (invoice, task detail, …) hide the floating tab bar. */
  readonly tabBarHidden = signal(false);

  private activeTabId: string | null = null;
  private highlightPositioned = false;
  private routerSub?: Subscription;
  private resizeObserver?: ResizeObserver;
  private keyboardListeners: PluginListenerHandle[] = [];

  async ngOnInit(): Promise<void> {
    void this.timer.refresh();
    this.updateTabBarVisibility();
    this.routerSub = this.router.events
      .pipe(filter((e): e is NavigationEnd => e instanceof NavigationEnd))
      .subscribe(() => {
        this.updateTabBarVisibility();
        this.scheduleHighlightUpdate();
      });

    // Hide the floating bar while typing so it never sits on top of the keyboard.
    if (Capacitor.isNativePlatform()) {
      this.keyboardListeners.push(
        await Keyboard.addListener('keyboardWillShow', () => this.keyboardOpen.set(true)),
        await Keyboard.addListener('keyboardWillHide', () => this.keyboardOpen.set(false)),
      );
    }
  }

  ngAfterViewInit(): void {
    this.scheduleHighlightUpdate(false);
    const track = this.tabBarTrackRef?.nativeElement;
    if (track && typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => {
        if (this.highlightPositioned) this.updateHighlight(false);
      });
      this.resizeObserver.observe(track);
    }
  }

  ngOnDestroy(): void {
    this.routerSub?.unsubscribe();
    this.resizeObserver?.disconnect();
    this.keyboardListeners.forEach((l) => void l.remove());
  }

  onTabsDidChange(event: { tab: string }): void {
    this.activeTabId = event.tab;
    this.scheduleHighlightUpdate();
  }

  /** Always land on a tab’s home route—never leave a drill-in stuck under that tab. */
  selectTab(tabId: string, event: Event): void {
    event.preventDefault();
    event.stopPropagation();
    void openTabRoot(this.router, tabId).then(() => {
      this.activeTabId = tabId;
      this.updateTabBarVisibility();
      this.scheduleHighlightUpdate();
    });
  }

  /** Mani, the assistant, in a sheet over whatever tab is open. */
  openMani(): void {
    const tab = this.tabs.find((t) => t.id === this.resolveActiveTab());
    void this.overlays.openMani(tab ? `Mobile app: ${tab.label}` : 'Mobile app');
  }

  private scheduleHighlightUpdate(animate = this.highlightPositioned): void {
    requestAnimationFrame(() => requestAnimationFrame(() => this.updateHighlight(animate)));
  }

  private resolveActiveTab(): string | null {
    if (this.activeTabId) return this.activeTabId;
    const path = this.router.url.split('?')[0];
    return this.tabs.find((t) => path === `/tabs/${t.id}` || path.startsWith(`/tabs/${t.id}/`))?.id ?? null;
  }

  private updateTabBarVisibility(): void {
    const path = this.router.url.split('?')[0];
    const onTabRoot = this.tabs.some((t) => path === `/tabs/${t.id}`);
    this.tabBarHidden.set(path.startsWith('/tabs/') && !onTabRoot);
  }

  private updateHighlight(animate: boolean): void {
    const track = this.tabBarTrackRef?.nativeElement;
    const tabId = this.resolveActiveTab();
    if (!track || !tabId) return;

    const index = this.tabs.findIndex((t) => t.id === tabId);
    const button = track.querySelectorAll('ion-tab-button').item(index) as HTMLElement | null;
    const content = button?.querySelector('.tab-bar-tab-content') as HTMLElement | null;
    if (!content) return;

    const trackRect = track.getBoundingClientRect();
    const rect = content.getBoundingClientRect();
    if (rect.width <= 0 || trackRect.width <= 0) return;

    const x = rect.left - trackRect.left;
    const y = rect.top - trackRect.top;
    this.highlightAnimate.set(animate);
    this.highlightTransform.set(`translate(${x}px, ${y}px)`);
    this.highlightVisible.set(true);
    this.highlightPositioned = true;
  }
}

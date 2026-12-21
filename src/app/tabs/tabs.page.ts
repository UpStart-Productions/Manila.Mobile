import {
  AfterViewInit,
  Component,
  ElementRef,
  OnDestroy,
  OnInit,
  ViewChild,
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
import { NavTabsService, type TabDef } from '../core/nav-tabs.service';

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

  private readonly navTabs = inject(NavTabsService);

  /** The current shell's tabs, with any tools this person put on the bar (core/nav-tabs.service.ts). */
  get tabs(): TabDef[] {
    return this.navTabs.tabs();
  }

  readonly highlightTransform = signal('translate(0px, 0px)');
  readonly highlightVisible = signal(false);
  readonly highlightAnimate = signal(false);
  readonly keyboardOpen = signal(false);
  /** Message-box screens (task, message topic) hide the floating tab bar. */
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
    this.tabBarHidden.set(TabsPage.COMPOSER_ROUTES.some((r) => r.test(path)));
  }

  /** Screens with a message box at the bottom: the bar would crowd it, so only these hide it. */
  private static readonly COMPOSER_ROUTES = [
    /^\/tabs\/tasks\/[^/]+$/,
    /^\/tabs\/visits\/properties\/[^/]+\/messages\/new$/,
    // A conversation in Messages, a service's thread, New message.
    /^\/tabs\/messages\/.+$/,
  ];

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

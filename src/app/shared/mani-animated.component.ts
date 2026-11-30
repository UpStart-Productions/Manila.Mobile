import { AfterViewInit, Component, ElementRef, OnDestroy, ViewChild, signal } from '@angular/core';
import type { AnimationItem } from 'lottie-web';

const MANI_LOTTIE_SRC = 'assets/brand/mani/mani-avatar-60.json';

/**
 * Mani, animated: the same Lottie animation the web app uses (Manila.Platform guide-avatar). The
 * static logo shows until the player loads, and stays if motion is reduced or loading fails. The
 * player is loaded on demand so it isn't in the app's start-up code.
 */
@Component({
  selector: 'app-mani-animated',
  host: { class: 'manila-mani-animated' },
  template: `
    @if (!playing()) {
      <img src="assets/brand/mani.svg" alt="" class="manila-mani-animated__static" />
    }
    <div #player class="manila-mani-animated__player" aria-hidden="true"></div>
  `,
})
export class ManiAnimatedComponent implements AfterViewInit, OnDestroy {
  @ViewChild('player', { static: true }) private player!: ElementRef<HTMLDivElement>;
  private anim: AnimationItem | null = null;
  readonly playing = signal(false);

  async ngAfterViewInit(): Promise<void> {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    try {
      const [{ default: lottie }, animationData] = await Promise.all([
        import('lottie-web/build/player/lottie_light'),
        fetch(MANI_LOTTIE_SRC).then((r) => r.json()),
      ]);
      this.anim = lottie.loadAnimation({
        container: this.player.nativeElement,
        renderer: 'svg',
        loop: true,
        autoplay: true,
        animationData,
      });
      this.anim.addEventListener('DOMLoaded', () => this.playing.set(true));
    } catch {
      /* keep the static logo */
    }
  }

  ngOnDestroy(): void {
    this.anim?.destroy();
  }
}

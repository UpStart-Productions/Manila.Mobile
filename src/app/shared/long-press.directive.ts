import { Directive, ElementRef, EventEmitter, HostListener, OnDestroy, Output, inject } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import { Haptics, ImpactStyle } from '@capacitor/haptics';

const HOLD_MS = 500;
/** A finger that drifts further than this is scrolling, not holding. */
const MOVE_PX = 10;

/**
 * `(appLongPress)` fires after a half-second hold, with a light tap of haptics. The click that follows the
 * hold is swallowed so a long-press doesn't also open the thing, and the system's long-press menu is blocked.
 */
@Directive({ selector: '[appLongPress]' })
export class LongPressDirective implements OnDestroy {
  @Output() readonly appLongPress = new EventEmitter<void>();
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  private timer: ReturnType<typeof setTimeout> | null = null;
  private startX = 0;
  private startY = 0;
  private fired = false;

  @HostListener('pointerdown', ['$event'])
  onDown(e: PointerEvent): void {
    this.fired = false;
    this.startX = e.clientX;
    this.startY = e.clientY;
    this.cancel();
    this.timer = setTimeout(() => {
      this.timer = null;
      this.fired = true;
      if (Capacitor.isNativePlatform()) void Haptics.impact({ style: ImpactStyle.Medium }).catch(() => undefined);
      this.appLongPress.emit();
    }, HOLD_MS);
  }

  @HostListener('pointermove', ['$event'])
  onMove(e: PointerEvent): void {
    if (this.timer && Math.hypot(e.clientX - this.startX, e.clientY - this.startY) > MOVE_PX) this.cancel();
  }

  @HostListener('pointerup')
  @HostListener('pointercancel')
  @HostListener('pointerleave')
  cancel(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
  }

  /** Capture phase, so it runs before the element's own (click) handler. */
  private readonly swallowClick = (e: Event) => {
    if (!this.fired) return;
    this.fired = false;
    e.preventDefault();
    e.stopImmediatePropagation();
  };

  constructor() {
    this.host.nativeElement.addEventListener('click', this.swallowClick, true);
  }

  @HostListener('contextmenu', ['$event'])
  onContextMenu(e: Event): void {
    e.preventDefault();
  }

  ngOnDestroy(): void {
    this.cancel();
    this.host.nativeElement.removeEventListener('click', this.swallowClick, true);
  }
}

import { Component, Input, signal } from '@angular/core';
import { LucideAngularModule } from 'lucide-angular';
import { Weather, weatherIcon, weatherIsDay, weatherIsLight, weatherPeek, weatherSky } from '../core/weather';

/** Home greeting row: square weather tile (tap) expands to a sky bar with details (dashboard Today). */
@Component({
  selector: 'app-weather-hero',
  imports: [LucideAngularModule],
  template: `
    <div
      class="manila-weather-hero manila-hero hello"
      [class.is-open]="open()"
      [class.is-light]="light"
      [attr.data-sky]="sky"
      [attr.data-time]="time"
    >
      <div class="manila-weather-hero__head">
        @if (weather) {
          <span class="manila-weather-sky" [class.is-open]="open()" [attr.data-sky]="sky" [attr.data-time]="time" aria-hidden="true">
            <span class="manila-weather-sky-decor">
              @for (bit of skyBits; track bit) {
                <i class="manila-weather-sky-bit"></i>
              }
            </span>
          </span>
          <button
            type="button"
            class="manila-weather-avatar"
            [attr.data-sky]="sky"
            [attr.aria-expanded]="open()"
            [attr.aria-label]="open() ? 'Back to greeting' : 'Show weather'"
            (click)="toggle()"
          >
            @if (sky === 'clear-day') {
              <span class="manila-weather-sun manila-weather-sun--full" aria-hidden="true"></span>
            } @else if (peek === 'sun') {
              <span class="manila-weather-sun manila-weather-sun--peek" aria-hidden="true"></span>
              <i-lucide class="manila-weather-avatar__front" name="cloud" [size]="22" [strokeWidth]="1.5"></i-lucide>
            } @else if (peek === 'moon') {
              <i-lucide class="manila-weather-avatar__peek" name="moon" [size]="16" [strokeWidth]="2"></i-lucide>
              <i-lucide class="manila-weather-avatar__front" name="cloud" [size]="22" [strokeWidth]="1.5"></i-lucide>
            } @else {
              <i-lucide class="manila-weather-avatar__main" [name]="icon" [size]="22" [strokeWidth]="1.5"></i-lucide>
            }
          </button>
        }
        <div class="manila-weather-heading" [class.is-open]="open()">
          <div class="manila-weather-greeting">
            <h1 class="t-title">{{ greeting }}</h1>
            <p class="t-secondary">{{ dateLine }}</p>
          </div>
          @if (weather) {
            <div class="manila-weather-details" [attr.aria-hidden]="!open()">
              <span class="manila-weather-details__temp t-body-strong">{{ weather.temp }}°</span>
              <span class="manila-weather-details__line t-secondary">
                {{ weather.summary }} · H {{ weather.high }}° L {{ weather.low }}°
                @if (weather.precipChance != null && weather.precipChance >= 20) {
                  · {{ weather.precipChance }}% {{ precipWord }}
                }
              </span>
              @if (weather.place) {
                <span class="manila-weather-details__place t-caption">{{ weather.place }}</span>
              }
            </div>
          }
        </div>
      </div>
    </div>
  `,
})
export class WeatherHeroComponent {
  @Input({ required: true }) greeting!: string;
  @Input({ required: true }) dateLine!: string;
  @Input() weather: Weather | null = null;

  readonly open = signal(false);
  readonly skyBits = Array.from({ length: 12 }, (_, i) => i);

  get sky(): ReturnType<typeof weatherSky> | null {
    return this.weather ? weatherSky(this.weather) : null;
  }

  get time(): 'day' | 'night' | null {
    return this.weather ? (weatherIsDay(this.weather) ? 'day' : 'night') : null;
  }

  get light(): boolean {
    return !!this.weather && weatherIsLight(this.weather);
  }

  get icon(): string {
    return this.weather ? weatherIcon(this.weather) : 'sun';
  }

  get peek(): 'sun' | 'moon' | null {
    return this.weather ? weatherPeek(this.weather) : null;
  }

  get precipWord(): string {
    const c = this.weather?.code ?? 0;
    return (c >= 71 && c <= 77) || c === 85 || c === 86 ? 'snow' : 'rain';
  }

  toggle(): void {
    if (!this.weather) return;
    this.open.update((v) => !v);
  }
}

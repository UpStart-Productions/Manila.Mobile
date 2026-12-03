import { DOCUMENT } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';

const SPRITE_HOST_ID = 'manila-lucide-sprite-host';
const SPRITE_URL = 'assets/lucide/lucide-sprite.svg';

/**
 * Inlines the lucide-static sprite into the document (same approach as Manila.Platform admin).
 * `<use href="#icon-name">` then works offline in Capacitor and in every dynamic icon component.
 */
@Injectable({ providedIn: 'root' })
export class LucideSpriteRegistryService {
  private readonly http = inject(HttpClient);
  private readonly document = inject(DOCUMENT);

  private spritePromise: Promise<void> | null = null;

  ensureSpriteLoaded(): Promise<void> {
    if (this.spritePromise) return this.spritePromise;

    if (this.document.getElementById(SPRITE_HOST_ID)) {
      this.spritePromise = Promise.resolve();
      return this.spritePromise;
    }

    this.spritePromise = firstValueFrom(this.http.get(SPRITE_URL, { responseType: 'text' })).then((svgText) => {
      if (this.document.getElementById(SPRITE_HOST_ID)) return;
      const host = this.document.createElement('div');
      host.id = SPRITE_HOST_ID;
      host.setAttribute('aria-hidden', 'true');
      host.style.position = 'absolute';
      host.style.width = '0';
      host.style.height = '0';
      host.style.overflow = 'hidden';
      host.innerHTML = svgText;
      this.document.body.appendChild(host);
    });

    return this.spritePromise;
  }
}
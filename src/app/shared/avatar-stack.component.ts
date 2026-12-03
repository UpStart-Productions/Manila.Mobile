import { Component, Input } from '@angular/core';
import { Person } from '../core/models';
import { resolveAssetUrl } from '../core/asset-url.util';
import { initials, personColor } from './initials';

/** Overlapping avatars in a pill (a board's members, top right of a project, Asana style). */
@Component({
  selector: 'app-avatar-stack',
  host: { class: 'manila-avatar-stack' },
  template: `
    @for (p of shown; track p.id) {
      <span class="manila-avatar manila-avatar--sm" [class]="p.avatarUrl ? '' : color(p.id || p.name)" [attr.aria-label]="p.name">
        @if (p.avatarUrl) { <img [src]="asset(p.avatarUrl)" alt="" /> } @else { {{ initials(p.name) }} }
      </span>
    }
    @if (people.length > max) {
      <span class="manila-avatar manila-avatar--sm manila-avatar--more">+{{ people.length - max }}</span>
    }
  `,
})
export class AvatarStackComponent {
  @Input() people: Person[] = [];
  @Input() max = 3;

  readonly initials = initials;
  readonly asset = resolveAssetUrl;

  get shown(): Person[] {
    return this.people.slice(0, this.max);
  }

  color(name: string): string {
    return personColor(name);
  }
}

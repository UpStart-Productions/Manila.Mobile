import { Component, Input } from '@angular/core';
import { LucideAngularModule } from 'lucide-angular';
import { resolveAssetUrl } from '../../core/asset-url.util';
import { initials, personColor } from '../../shared/initials';
import { InvoiceFlow, InvoiceParty } from './invoice.util';

/**
 * Who's on the other side of an invoice, with a bank-statement arrow in the corner: ↙ green for money in,
 * ↗ coral for money out. A person (crew billing the business) shows their photo or initials in a circle;
 * a client account shows its initials in a rounded square.
 */
@Component({
  selector: 'app-invoice-party-avatar',
  imports: [LucideAngularModule],
  host: { class: 'manila-party-avatar', '[class.manila-party-avatar--lg]': "size === 'lg'" },
  template: `
    @if (party.person) {
      <span class="manila-avatar" [class.manila-avatar--lg]="size === 'lg'" [class]="party.person.avatarUrl ? '' : color(party.person.id)" aria-hidden="true">
        @if (party.person.avatarUrl) { <img [src]="asset(party.person.avatarUrl)" alt="" /> } @else { {{ initials(party.name) }} }
      </span>
    } @else {
      <span class="manila-tile" [class.manila-tile--lg]="size === 'lg'" aria-hidden="true">{{ initials(party.name) }}</span>
    }
    <span class="manila-party-avatar__flow" [class.manila-party-avatar__flow--in]="flow === 'in'" [class.manila-party-avatar__flow--out]="flow === 'out'" [attr.aria-label]="flow === 'in' ? 'Money in' : 'Money out'">
      <i-lucide [name]="flow === 'in' ? 'arrow-down-left' : 'arrow-up-right'" [size]="size === 'lg' ? 14 : 11" [strokeWidth]="3"></i-lucide>
    </span>
  `,
})
export class InvoicePartyAvatarComponent {
  @Input({ required: true }) party!: InvoiceParty;
  @Input({ required: true }) flow!: InvoiceFlow;
  @Input() size: 'md' | 'lg' = 'md';

  readonly initials = initials;
  readonly color = personColor;

  asset(url: string): string | null {
    return resolveAssetUrl(url, 'sm');
  }
}

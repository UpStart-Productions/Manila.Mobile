import { Component, Input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LucideAngularModule } from 'lucide-angular';

/** Entry row to a property's message topics — same on Visits home and visit detail. */
@Component({
  selector: 'app-property-messages-row',
  imports: [RouterLink, LucideAngularModule],
  template: `
    <a
      class="manila-row"
      [routerLink]="['/tabs/visits/properties', clientId, 'messages']"
      [queryParams]="visitId ? { visitId } : null"
    >
      <span class="manila-tile"><i-lucide name="message-square" [size]="18"></i-lucide></span>
      <span class="manila-row__text">
        <span class="manila-row__title">{{ title }}</span>
        @if (subtitle) {
          <span class="manila-row__sub">{{ subtitle }}</span>
        }
      </span>
      @if (unreadCount > 0) {
        <span
          class="count-badge"
          [class.count-badge--info]="!unreadUrgent"
          [class.count-badge--urgent]="unreadUrgent"
        >{{ unreadCount > 99 ? '99+' : unreadCount }}</span>
      }
      <i-lucide name="chevron-right" [size]="18" class="t-muted"></i-lucide>
    </a>
  `,
})
export class PropertyMessagesRowComponent {
  @Input({ required: true }) clientId!: string;
  @Input() visitId?: string | null;
  @Input() title = 'Messages';
  @Input() subtitle?: string | null;
  @Input() unreadCount = 0;
  @Input() unreadUrgent = false;
}
import { Component, Input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LucideAngularModule } from 'lucide-angular';

/** Entry row to messages: a service's thread (visit detail) or a property's conversations (Visits home). */
@Component({
  selector: 'app-property-messages-row',
  imports: [RouterLink, LucideAngularModule],
  template: `
    <!-- A service opens its own thread in Messages; a property opens its list of conversations. -->
    <a
      class="manila-row"
      [routerLink]="visitId ? ['/tabs/messages/service', visitId] : ['/tabs/visits/properties', clientId, 'messages']"
      [queryParams]="visitId ? { clientId, title: serviceTitle } : null"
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
  /** A service: the row opens that service's messages (one thread, no title needed). */
  @Input() visitId?: string | null;
  /** The service's name for the thread's header before it loads ("Cleaning · Sun, Dec 20"). */
  @Input() serviceTitle?: string | null;
  @Input() title = 'Messages';
  @Input() subtitle?: string | null;
  @Input() unreadCount = 0;
  @Input() unreadUrgent = false;
}
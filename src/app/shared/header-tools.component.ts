import { Component, Input, OnInit, computed, inject } from '@angular/core';
import { LucideAngularModule } from 'lucide-angular';
import { OverlaysService } from '../core/overlays.service';
import { NotificationsService } from '../core/notifications.service';
import { SearchContextService } from '../core/search-context.service';
import { AuthService } from '../core/auth.service';
import { shellFor } from '../core/shell';

/**
 * Search and the notifications bell, in every header (main and detail screens), always in the same
 * place. Search follows the screen: app-wide by default, or the screen's own search when it has one
 * (core/search-context.service.ts).
 */
@Component({
  selector: 'app-header-tools',
  imports: [LucideAngularModule],
  // display: contents, so search, bell and the header's other buttons are all children of one row
  // with one gap (a nested row added its own spacing and threw the icons off).
  host: { class: 'manila-header-tools' },
  template: `
    @if (showSearch()) {
      <button type="button" class="manila-icon-btn" aria-label="Search" (click)="search()">
        <i-lucide name="search" [size]="22"></i-lucide>
      </button>
    }
    @if (showBell) {
      <button type="button" class="manila-icon-btn" [attr.aria-label]="bellLabel()" (click)="overlays.openNotifications()">
        <i-lucide name="bell" [size]="22"></i-lucide>
        @if (notifications.unread() > 0) {
          <span class="manila-badge">{{ notifications.unread() > 99 ? '99+' : notifications.unread() }}</span>
        }
      </button>
    }
  `,
})
export class HeaderToolsComponent implements OnInit {
  /** Screens like a project board turn the bell off to keep the header uncluttered. */
  @Input() showBell = true;
  readonly overlays = inject(OverlaysService);
  readonly notifications = inject(NotificationsService);
  private readonly context = inject(SearchContextService);
  private readonly auth = inject(AuthService);
  /** No app-wide search in the crew shell: there's nothing for them to search beyond their visits. */
  readonly showSearch = computed(() => shellFor(this.auth.currentUser()) !== 'crew');

  ngOnInit(): void {
    void this.notifications.refreshUnread();
  }

  search(): void {
    const scope = this.context.current;
    if (scope) scope.start();
    else void this.overlays.openSearch();
  }

  bellLabel(): string {
    const n = this.notifications.unread();
    return n ? `Notifications, ${n} unread` : 'Notifications';
  }
}

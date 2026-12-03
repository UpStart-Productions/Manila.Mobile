import { Injectable, inject } from '@angular/core';
import { ModalController } from '@ionic/angular/standalone';
import { blurOnClose, bottomSheet, keyboardSyncedEnter } from '../shared/sheets/bottom-sheet';
import { CalendarService } from '../shared/calendar/calendar.service';
import { QuickAddTaskService } from '../shared/quick-add/quick-add-task.service';
import { SearchPage } from '../features/search/search.page';
import type { MenuItem, MenuSheetOptions } from '../shared/sheets/menu-sheet.component';

export type { MenuItem, MenuSheetOptions } from '../shared/sheets/menu-sheet.component';

/** Opens the app-wide sheets (search, notifications, Mani) and a screen's ••• menu. */
@Injectable({ providedIn: 'root' })
export class OverlaysService {
  private readonly modals = inject(ModalController);
  private readonly quickAdd = inject(QuickAddTaskService);
  private readonly calendar = inject(CalendarService);

  constructor() {
    // Load the sheets in the background after start-up, so the first tap opens one instantly
    // instead of waiting on its code.
    setTimeout(() => {
      void import('../shared/sheets/menu-sheet.component');
      void import('../shared/sheets/picker-sheet.component');
      void import('../shared/calendar/manila-calendar.sheet');
      void import('../features/people/person-detail.sheet');
    }, 1500);
  }

  /** Full-screen search modal. No keyboardStandIn — that raises iOS keyboard before the modal and flickers (see quick-add). */
  async openSearch(initialQuery = ''): Promise<void> {
    const modal = await this.modals.create({
      component: SearchPage,
      componentProps: { initialQuery },
      keyboardClose: false,
      enterAnimation: keyboardSyncedEnter,
    });
    blurOnClose(modal);
    await modal.present();
  }

  async openNotifications(): Promise<void> {
    const { NotificationsSheet } = await import('../features/notifications/notifications.sheet');
    const modal = await this.modals.create({ component: NotificationsSheet });
    await modal.present();
  }

  /** Rental booking calendar (same sheet as Time; `rental` input). pickWeek: tap a day returns yyyy-mm-dd. */
  async openCalendar(opts: { pickWeek?: boolean } = {}): Promise<string | undefined> {
    const pickWeek = opts.pickWeek ?? false;
    const iso = await this.calendar.pick({ rental: true, pickWeek, tapSelect: pickWeek });
    return typeof iso === 'string' ? iso : undefined;
  }

  /** `send` goes to Mani right away; `draft` only fills the message box. */
  async openMani(pageTitle = 'Mobile app', opts: { send?: string; draft?: string } = {}): Promise<void> {
    const { ManiChatComponent } = await import('../features/mani/mani-chat.component');
    const modal = await this.modals.create({
      component: ManiChatComponent,
      componentProps: { pageTitle, initialPrompt: opts.send, draft: opts.draft ?? '' },
    });
    await modal.present();
  }

  /**
   * Quick add a task; resolves with the new task, or null when closed. Every Add task in the app
   * goes through here to the one shared sheet. Call it straight from the tap (no await before it).
   */
  addTask(opts: { projectId?: string; sectionId?: string } = {}): Promise<unknown | null> {
    return this.quickAdd.open(opts);
  }

  /** A screen's ••• menu, or a settings sheet when options give it a title. */
  async openMenu(items: MenuItem[], options: MenuSheetOptions = {}): Promise<void> {
    const { MenuSheetComponent } = await import('../shared/sheets/menu-sheet.component');
    const modal = await this.modals.create({
      component: MenuSheetComponent,
      componentProps: { items, options },
      ...bottomSheet(),
    });
    await modal.present();
  }
}
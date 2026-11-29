import { Injectable, inject } from '@angular/core';
import { ActionSheetController, ModalController } from '@ionic/angular/standalone';

export interface MenuItem {
  label: string;
  handler: () => void | Promise<void>;
  role?: 'destructive';
}

/** Opens the app-wide sheets (search, notifications, Mani) and a screen's ••• menu. */
@Injectable({ providedIn: 'root' })
export class OverlaysService {
  private readonly modals = inject(ModalController);
  private readonly sheets = inject(ActionSheetController);

  async openSearch(initialQuery = ''): Promise<void> {
    const { SearchPage } = await import('../features/search/search.page');
    const modal = await this.modals.create({ component: SearchPage, componentProps: { initialQuery } });
    await modal.present();
  }

  async openNotifications(): Promise<void> {
    const { NotificationsSheet } = await import('../features/notifications/notifications.sheet');
    const modal = await this.modals.create({
      component: NotificationsSheet,
      presentingElement: document.querySelector('ion-router-outlet') ?? undefined,
    });
    await modal.present();
  }

  /** `send` goes to Mani right away; `draft` only fills the message box. */
  async openMani(pageTitle = 'Mobile app', opts: { send?: string; draft?: string } = {}): Promise<void> {
    const { ManiChatComponent } = await import('../features/mani/mani-chat.component');
    const modal = await this.modals.create({
      component: ManiChatComponent,
      componentProps: { pageTitle, initialPrompt: opts.send, draft: opts.draft ?? '' },
      presentingElement: document.querySelector('ion-router-outlet') ?? undefined,
    });
    await modal.present();
  }

  /** Quick add a task; resolves with the new task, or null when cancelled. */
  async addTask(opts: { projectId?: string; sectionId?: string } = {}): Promise<unknown | null> {
    const { TaskAddSheet } = await import('../features/tasks/task-add.sheet');
    const modal = await this.modals.create({
      component: TaskAddSheet,
      componentProps: { projectId: opts.projectId ?? '', sectionId: opts.sectionId ?? '' },
      presentingElement: document.querySelector('ion-router-outlet') ?? undefined,
    });
    await modal.present();
    const { data, role } = await modal.onDidDismiss();
    return role === 'created' ? data : null;
  }

  async openMenu(header: string | undefined, items: MenuItem[]): Promise<void> {
    const sheet = await this.sheets.create({
      header,
      buttons: [
        ...items.map((i) => ({ text: i.label, role: i.role, handler: () => void i.handler() })),
        { text: 'Cancel', role: 'cancel' },
      ],
    });
    await sheet.present();
  }
}

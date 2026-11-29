import { ActionSheetController } from '@ionic/angular/standalone';
import { Project } from '../core/models';

/** Pick an active project from an action sheet (accounts' names shown for context). Null when cancelled. */
export async function pickProject(sheets: ActionSheetController, projects: Project[], header = 'Start a timer on…'): Promise<Project | null> {
  const active = projects.filter((p) => p.isActive).slice(0, 30);
  return new Promise(async (resolve) => {
    const sheet = await sheets.create({
      header,
      buttons: [
        ...active.map((p) => ({
          text: p.client ? `${p.name} · ${p.client.name}` : p.name,
          handler: () => resolve(p),
        })),
        { text: 'Cancel', role: 'cancel', handler: () => resolve(null) },
      ],
    });
    sheet.onDidDismiss().then(() => resolve(null));
    await sheet.present();
  });
}

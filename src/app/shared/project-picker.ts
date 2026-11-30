import { Project } from '../core/models';
import { PickerService } from './sheets/picker.service';

/** Pick an active project in the shared picker sheet (accounts shown for context). Null when closed. */
export async function pickProject(picker: PickerService, projects: Project[], title = 'Start a timer on…'): Promise<Project | null> {
  const active = projects.filter((p) => p.isActive);
  const id = await picker.pick({
    title,
    options: active.map((p) => ({ id: p.id, label: p.name, sub: p.client?.name, color: p.color ?? null })),
    searchPlaceholder: 'Search projects',
  });
  return active.find((p) => p.id === id) ?? null;
}

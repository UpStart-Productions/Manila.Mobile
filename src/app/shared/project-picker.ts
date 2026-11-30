import { Project } from '../core/models';
import { PickerService } from './sheets/picker.service';

/** Pick an active project in the shared picker sheet (accounts shown for context). Null when closed. */
export async function pickProject(picker: PickerService, projects: Project[], title = 'Start a timer on…'): Promise<Project | null> {
  const active = projects.filter((p) => p.isActive);
  const id = await picker.pick({
    title,
    options: active.map((p) => ({ id: p.id, label: p.name, sub: p.client?.name, color: p.color ?? null })),
  });
  return active.find((p) => p.id === id) ?? null;
}

/** Billing task on a project (Design, Development…). Null when dismissed; skip when the project has no tasks. */
export async function pickProjectTask(picker: PickerService, project: Project): Promise<string | null | undefined> {
  const tasks = project.tasks ?? [];
  if (!tasks.length) return null;
  return picker.pick({
    title: 'Which task?',
    options: tasks.map((t) => ({ id: t.id, label: t.name })),
  });
}

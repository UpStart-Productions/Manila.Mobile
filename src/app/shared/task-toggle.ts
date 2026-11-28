import { WritableSignal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { Haptics, ImpactStyle } from '@capacitor/haptics';
import { Capacitor } from '@capacitor/core';
import { ToastController } from '@ionic/angular/standalone';
import { Task } from '../core/models';
import { TasksService } from '../core/tasks.service';

/**
 * Flip a task's done state optimistically in `list`, save it, and roll back
 * with a toast if the save fails. `busy` tracks ids with a save in flight.
 */
export async function toggleTaskCompleted(
  task: Task,
  list: WritableSignal<Task[]>,
  busy: WritableSignal<Set<string>>,
  tasksService: TasksService,
  toasts: ToastController,
): Promise<void> {
  if (busy().has(task.id)) return;
  const next = !task.isCompleted;
  const patch = (done: boolean) =>
    list.update((tasks) =>
      tasks.map((t) => (t.id === task.id ? { ...t, isCompleted: done, completedAt: done ? new Date().toISOString() : null } : t)),
    );

  busy.update((s) => new Set(s).add(task.id));
  patch(next);
  if (next && Capacitor.isNativePlatform()) void Haptics.impact({ style: ImpactStyle.Light }).catch(() => undefined);

  try {
    await firstValueFrom(tasksService.setCompleted(task.id, next));
  } catch {
    patch(!next);
    const toast = await toasts.create({
      message: 'That change did not save. Try again.',
      duration: 2500,
      position: 'top',
      color: 'danger',
    });
    await toast.present();
  } finally {
    busy.update((s) => {
      const copy = new Set(s);
      copy.delete(task.id);
      return copy;
    });
  }
}

import { Injectable } from '@angular/core';
import { Task } from '../../core/models';
import type { QuickAddTaskComponent } from './quick-add-task.component';

export interface QuickAddOptions {
  projectId?: string;
  sectionId?: string;
  /** Adding subtasks: the sheet stays open after each one. */
  parent?: { id: string; name: string; projectId: string };
  /** Called with each task as it is created (so a screen can update live). */
  onCreated?: (task: Task) => void;
}

/** Opens the app's one Add task sheet (mounted in the app root). Call open() directly from the tap. */
@Injectable({ providedIn: 'root' })
export class QuickAddTaskService {
  private sheet: QuickAddTaskComponent | null = null;

  register(sheet: QuickAddTaskComponent): void {
    this.sheet = sheet;
  }

  /** Resolves with the new task, or null when closed. Must run synchronously inside the tap handler. */
  open(opts: QuickAddOptions = {}): Promise<Task | null> {
    return this.sheet ? this.sheet.show(opts) : Promise.resolve(null);
  }
}

import { Component, EventEmitter, Input, Output } from '@angular/core';
import { IonItem, IonLabel } from '@ionic/angular/standalone';
import { LucideAngularModule } from 'lucide-angular';
import { Task } from '../core/models';
import { dueBucket, dueLabel } from '../core/tasks.service';

/** One task in a list: a tap-to-complete circle, the name, and its due date and counts. */
@Component({
  selector: 'app-task-row',
  imports: [IonItem, IonLabel, LucideAngularModule],
  template: `
    <ion-item lines="full" [button]="true" [detail]="false" class="task-row" [class.is-done]="task.isCompleted" (click)="open.emit(task)">
      <button
        type="button"
        slot="start"
        class="check"
        [class.is-checked]="task.isCompleted"
        [disabled]="busy"
        [attr.aria-label]="task.isCompleted ? 'Mark ' + task.name + ' not done' : 'Mark ' + task.name + ' done'"
        (click)="$event.stopPropagation(); toggle.emit(task)"
      >
        <i-lucide [name]="task.isCompleted ? 'circle-check' : 'circle'" [size]="24" [strokeWidth]="task.isCompleted ? 2.25 : 1.75"></i-lucide>
      </button>
      <ion-label class="ion-text-wrap">
        <p class="name">{{ task.name }}</p>
        @if (hasMeta) {
          <p class="meta">
            @if (due) {
              <span class="due" [class.overdue]="bucket === 'overdue' && !task.isCompleted" [class.today]="bucket === 'today' && !task.isCompleted">
                <i-lucide name="calendar-days" [size]="13"></i-lucide>{{ due }}
              </span>
            }
            @if (showProject && task.project) {
              <span class="project"><span class="dot" [style.background]="task.project.color || 'var(--manila-ocean)'"></span>{{ task.project.name }}</span>
            }
            @if (task.parent) {
              <span><i-lucide name="list-tree" [size]="13"></i-lucide>{{ task.parent.name }}</span>
            }
            @if (task.subtaskCount) {
              <span><i-lucide name="list-checks" [size]="13"></i-lucide>{{ task.completedSubtaskCount }}/{{ task.subtaskCount }}</span>
            }
            @if (task.commentCount) {
              <span><i-lucide name="message-square" [size]="13"></i-lucide>{{ task.commentCount }}</span>
            }
            @if (showAssignee && task.assignee) {
              <span><i-lucide name="user-round" [size]="13"></i-lucide>{{ task.assignee.name }}</span>
            }
          </p>
        }
      </ion-label>
    </ion-item>
  `,
  styles: [
    `
      .task-row {
        --background: transparent;
        --padding-start: 0.5rem;
        --inner-padding-end: 0.875rem;
        --min-height: 3.5rem;
        --border-color: var(--manila-border);
      }
      .check {
        display: flex;
        align-items: center;
        justify-content: center;
        width: 2.75rem;
        height: 2.75rem;
        margin: 0 0.25rem 0 0;
        padding: 0;
        border: 0;
        background: none;
        color: #b4c3cf;
        -webkit-tap-highlight-color: transparent;
      }
      .check.is-checked {
        color: var(--ion-color-success);
      }
      .check:disabled {
        opacity: 0.5;
      }
      .name {
        margin: 0;
        font-size: 0.9875rem;
        font-weight: 500;
        line-height: 1.35;
        color: var(--manila-navy);
      }
      .is-done .name {
        color: var(--manila-text-faint);
        text-decoration: line-through;
      }
      .meta {
        display: flex;
        flex-wrap: wrap;
        gap: 0.25rem 0.75rem;
        margin: 0.25rem 0 0;
        font-size: 0.8125rem;
        color: var(--manila-text-muted);
      }
      .meta span {
        display: inline-flex;
        align-items: center;
        gap: 0.25rem;
        min-width: 0;
      }
      .due.today {
        color: var(--manila-ocean-dark);
        font-weight: 600;
      }
      .due.overdue {
        color: var(--manila-coral-dark);
        font-weight: 600;
      }
      .dot {
        width: 0.5rem;
        height: 0.5rem;
        border-radius: 50%;
        flex: 0 0 auto;
      }
    `,
  ],
})
export class TaskRowComponent {
  @Input({ required: true }) task!: Task;
  @Input() showProject = false;
  @Input() showAssignee = false;
  @Input() busy = false;
  @Output() readonly toggle = new EventEmitter<Task>();
  /** Row tapped (not the check circle): open the task. */
  @Output() readonly open = new EventEmitter<Task>();

  get due(): string | null {
    return dueLabel(this.task);
  }

  get bucket() {
    return dueBucket(this.task);
  }

  get hasMeta(): boolean {
    const t = this.task;
    return !!(
      this.due ||
      (this.showProject && t.project) ||
      t.parent ||
      t.subtaskCount ||
      t.commentCount ||
      (this.showAssignee && t.assignee)
    );
  }
}

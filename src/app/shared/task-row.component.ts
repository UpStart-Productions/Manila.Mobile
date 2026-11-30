import { Component, EventEmitter, Input, Output } from '@angular/core';
import { IonItem, IonLabel } from '@ionic/angular/standalone';
import { LucideAngularModule } from 'lucide-angular';
import { Task } from '../core/models';
import { resolveAssetUrl } from '../core/asset-url.util';
import { initials, personColor } from './initials';
import { dueBucket, dueLabel } from '../core/tasks.service';

/**
 * One task in a list. `item` (default): a tap-to-complete circle, the name, and its due date and counts.
 * `table`: Asana's project list, one line per task with an assignee column.
 */
@Component({
  selector: 'app-task-row',
  imports: [IonItem, IonLabel, LucideAngularModule],
  template: `
    @if (variant === 'table') {
      <div class="manila-table-row" role="button" (click)="open.emit(task)">
        <button
          type="button"
          class="manila-check"
          [class.is-checked]="task.isCompleted"
          [disabled]="busy"
          [attr.aria-label]="task.isCompleted ? 'Mark ' + task.name + ' not done' : 'Mark ' + task.name + ' done'"
          (click)="$event.stopPropagation(); toggle.emit(task)"
        >
          <i-lucide [name]="task.isCompleted ? 'circle-check' : 'circle-check-big'" [size]="22" [strokeWidth]="1.5"></i-lucide>
        </button>
        <div class="manila-table-row__main">
          <span class="t-body t-ellipsis" [class.t-done]="task.isCompleted">{{ task.name }}</span>
        </div>
        <div class="manila-table-row__col">
          @if (task.assignee; as a) {
            <span class="manila-avatar manila-avatar--sm" [class]="a.avatarUrl ? '' : color(a.name)">
              @if (a.avatarUrl) { <img [src]="asset(a.avatarUrl)" alt="" /> } @else { {{ initials(a.name) }} }
            </span>
            <span class="t-ellipsis">{{ a.name }}</span>
          } @else {
            <span class="t-faint">–</span>
          }
        </div>
      </div>
    } @else {
    <ion-item lines="full" [button]="true" [detail]="false" (click)="open.emit(task)">
      <button
        type="button"
        slot="start"
        class="manila-check"
        [class.is-checked]="task.isCompleted"
        [disabled]="busy"
        [attr.aria-label]="task.isCompleted ? 'Mark ' + task.name + ' not done' : 'Mark ' + task.name + ' done'"
        (click)="$event.stopPropagation(); toggle.emit(task)"
      >
        <i-lucide [name]="task.isCompleted ? 'circle-check' : 'circle'" [size]="24" [strokeWidth]="task.isCompleted ? 2.25 : 1.75"></i-lucide>
      </button>
      <ion-label class="ion-text-wrap">
        <div class="t-body" [class.t-done]="task.isCompleted">{{ task.name }}</div>
        @if (hasMeta) {
          <div class="manila-meta">
            @if (due) {
              <span [class.is-alert]="bucket === 'overdue' && !task.isCompleted" [class.is-accent]="bucket === 'today' && !task.isCompleted">
                <i-lucide name="calendar-days" [size]="14"></i-lucide>{{ due }}
              </span>
            }
            @if (showProject && task.project) {
              <span><span class="manila-dot" [style.background]="task.project.color || null"></span>{{ task.project.name }}</span>
            }
            @if (task.parent) {
              <span><i-lucide name="list-tree" [size]="14"></i-lucide>{{ task.parent.name }}</span>
            }
            @if (task.subtaskCount) {
              <span><i-lucide name="list-checks" [size]="14"></i-lucide>{{ task.completedSubtaskCount }}/{{ task.subtaskCount }}</span>
            }
            @if (task.commentCount) {
              <span><i-lucide name="message-square" [size]="14"></i-lucide>{{ task.commentCount }}</span>
            }
            @if (showAssignee && task.assignee) {
              <span><i-lucide name="user-round" [size]="14"></i-lucide>{{ task.assignee.name }}</span>
            }
          </div>
        }
      </ion-label>
    </ion-item>
    }
  `,
})
export class TaskRowComponent {
  @Input({ required: true }) task!: Task;
  @Input() showProject = false;
  @Input() showAssignee = false;
  @Input() busy = false;
  @Input() variant: 'item' | 'table' = 'item';
  @Output() readonly toggle = new EventEmitter<Task>();
  /** Row tapped (not the check circle): open the task. */
  @Output() readonly open = new EventEmitter<Task>();

  readonly initials = initials;
  readonly asset = resolveAssetUrl;
  color(name: string): string {
    return personColor(name);
  }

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

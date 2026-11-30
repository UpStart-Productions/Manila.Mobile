import { Component, EventEmitter, Input, Output } from '@angular/core';
import { IonList } from '@ionic/angular/standalone';
import { Task } from '../core/models';
import { TaskRowComponent } from './task-row.component';

/** "Due today and overdue" section: heading, count, empty note, scrollable card of task rows. */
@Component({
  selector: 'app-due-today-overdue-list',
  imports: [IonList, TaskRowComponent],
  template: `
    <div class="manila-section-head">
      Due today and overdue
      @if (loaded) {
        <span class="count-badge">{{ tasks.length }}</span>
      }
    </div>
    @if (loaded && !tasks.length) {
      <p class="manila-note">Nothing due today. Nice.</p>
    } @else if (tasks.length) {
      <div class="manila-card" [class.manila-card--scroll]="scroll">
        <ion-list>
          @for (task of tasks; track task.id) {
            <app-task-row
              [task]="task"
              [showProject]="true"
              [busy]="busy.has(task.id)"
              (toggle)="toggle.emit($event)"
              (open)="open.emit($event)"
            ></app-task-row>
          }
        </ion-list>
      </div>
    }
  `,
})
export class DueTodayOverdueListComponent {
  @Input({ required: true }) tasks!: Task[];
  @Input({ required: true }) busy!: Set<string>;
  /** When false, hide the count and empty state until data has loaded (Home). */
  @Input() loaded = true;
  /** Cap height (~five rows) and scroll the rest inside the card. */
  @Input() scroll = true;

  @Output() readonly toggle = new EventEmitter<Task>();
  @Output() readonly open = new EventEmitter<Task>();
}
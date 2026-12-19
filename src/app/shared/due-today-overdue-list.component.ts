import { Component, EventEmitter, Input, Output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LucideAngularModule } from 'lucide-angular';
import { IonList } from '@ionic/angular/standalone';
import { Task } from '../core/models';
import { TaskRowComponent } from './task-row.component';

/** Tasks tab: soonest due assigned work (window + cap from tasks.service dueSoonTasks). */
@Component({
  selector: 'app-due-today-overdue-list',
  imports: [IonList, TaskRowComponent, RouterLink, LucideAngularModule],
  template: `
    <div class="manila-section-head">
      Due soon
      @if (loaded) {
        <span class="count-badge">{{ inWindow }}</span>
      }
    </div>
    @if (loaded && !tasks.length) {
      <p class="manila-note">Nothing due in the next week. Nice.</p>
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
    @if (loaded && moreInWindow > 0) {
      <p class="manila-note due-soon-more">and {{ moreInWindow }} more due soon</p>
    }
    @if (loaded && olderOverdue > 0) {
      <div class="manila-list-footnote due-soon-footnote">
        <i-lucide name="circle-alert" [size]="16"></i-lucide>
        <span>{{ olderOverdue }} overdue more than a week</span>
        <a routerLink="/tabs/projects">All projects</a>
      </div>
    }
  `,
  styles: [
    `
      .due-soon-more {
        margin-top: calc(-1 * var(--space-2));
      }
      .due-soon-footnote {
        margin-left: var(--space-4);
        margin-right: var(--space-4);
      }
    `,
  ],
})
export class DueTodayOverdueListComponent {
  @Input({ required: true }) tasks!: Task[];
  @Input({ required: true }) busy!: Set<string>;
  @Input() inWindow = 0;
  @Input() moreInWindow = 0;
  @Input() olderOverdue = 0;
  @Input() loaded = true;
  @Input() scroll = false;

  @Output() readonly toggle = new EventEmitter<Task>();
  @Output() readonly open = new EventEmitter<Task>();
}
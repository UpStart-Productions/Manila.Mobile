import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  IonLabel,
  IonList,
  IonSegment,
  IonSegmentButton,
  IonSpinner,
} from '@ionic/angular/standalone';
import { LucideAngularModule } from 'lucide-angular';
import { MyWeekRowComponent } from './my-week-row.component';
import { MyWeekService } from './my-week.service';

@Component({
  selector: 'app-my-week-panel',
  imports: [
    RouterLink,
    LucideAngularModule,
    MyWeekRowComponent,
    IonList,
    IonSegment,
    IonSegmentButton,
    IonLabel,
    IonSpinner,
  ],
  template: `
    <div class="manila-section-head">
      My week
      <a class="manila-section-action" routerLink="/tabs/tasks">Tasks</a>
    </div>

    <div class="manila-segment my-week-segment">
      <ion-segment [value]="tab()" (ionChange)="setTab($any($event).detail.value)">
        <ion-segment-button value="today">
          <ion-label>Today@if (store.todayCount()) { ({{ store.todayCount() }}) }</ion-label>
        </ion-segment-button>
        <ion-segment-button value="week">
          <ion-label>This week@if (store.aheadCount()) { ({{ store.aheadCount() }}) }</ion-label>
        </ion-segment-button>
        <ion-segment-button value="waiting">
          <ion-label>Waiting@if (store.weekWaiting().length) { ({{ store.weekWaiting().length }}) }</ion-label>
        </ion-segment-button>
      </ion-segment>
    </div>

    <div class="manila-card manila-card--flush">
      @if (store.loading()) {
        <div class="manila-state"><ion-spinner name="crescent"></ion-spinner></div>
      } @else if (store.firstRun()) {
        <div class="manila-state">
          <div class="manila-state-icon"><i-lucide name="sun" [size]="26"></i-lucide></div>
          <h2>All caught up</h2>
          <p class="t-secondary">What's due, what's happening and what's waiting on you shows up here.</p>
        </div>
      } @else {
        @switch (tab()) {
          @case ('today') {
            @if (store.weekOverdue().length) {
              <p class="manila-list-section-label manila-list-section-label--danger">Overdue this week</p>
              <ion-list>
                @for (r of store.weekOverdueShown(); track r.key) {
                  <app-my-week-row [row]="r" [busy]="store.busyRow() === r.key" (done)="store.markDone($event)"></app-my-week-row>
                }
              </ion-list>
              @if (store.weekOverdue().length > store.weekOverdueShown().length) {
                <div class="manila-list-footnote">
                  <i-lucide name="circle-alert" [size]="16"></i-lucide>
                  <span>and {{ store.weekOverdue().length - store.weekOverdueShown().length }} more</span>
                  <a routerLink="/tabs/tasks">Tasks</a>
                </div>
              }
            }
            @if (store.weekInvoices().length) {
              <p class="manila-list-section-label">Invoices</p>
              <ion-list>
                @for (r of store.weekInvoicesShown(); track r.key) {
                  <app-my-week-row [row]="r" (done)="store.markDone($event)"></app-my-week-row>
                }
              </ion-list>
              @if (store.weekInvoices().length > store.weekInvoicesShown().length) {
                <div class="manila-list-footnote">
                  <i-lucide name="receipt" [size]="16"></i-lucide>
                  <span>and {{ store.weekInvoices().length - store.weekInvoicesShown().length }} more</span>
                  <a routerLink="/tabs/invoices">Invoices</a>
                </div>
              }
            }
            @if (store.weekToday().length) {
              <p class="manila-list-section-label">Today</p>
              <ion-list>
                @for (r of store.weekToday(); track r.key) {
                  <app-my-week-row [row]="r" [busy]="store.busyRow() === r.key" (done)="store.markDone($event)"></app-my-week-row>
                }
              </ion-list>
            }
            @if (!store.todayCount()) {
              <p class="manila-note my-week-quiet">Nothing due today.</p>
            }
          }
          @case ('week') {
            @for (d of store.weekAhead(); track d.day) {
              <p class="manila-list-section-label">{{ d.label }}</p>
              <ion-list>
                @for (r of d.rows; track r.key) {
                  <app-my-week-row [row]="r" [busy]="store.busyRow() === r.key" (done)="store.markDone($event)"></app-my-week-row>
                }
              </ion-list>
            } @empty {
              <p class="manila-note my-week-quiet">Nothing coming up in the next seven days.</p>
            }
          }
          @case ('waiting') {
            @if (store.weekWaiting().length) {
              <ion-list>
                @for (r of store.weekWaiting(); track r.key) {
                  <app-my-week-row [row]="r" [busy]="store.busyRow() === r.key" (done)="store.markDone($event)"></app-my-week-row>
                }
              </ion-list>
            } @else {
              <p class="manila-note my-week-quiet">Nothing waiting on you.</p>
            }
          }
        }
      }
    </div>
  `,
  styles: [
    `
      .my-week-segment {
        margin-top: calc(-1 * var(--space-2));
      }

      .my-week-quiet {
        margin: var(--space-3) var(--space-4) var(--space-4);
      }
    `,
  ],
})
export class MyWeekPanelComponent {
  readonly store = inject(MyWeekService);

  private readonly picked = signal('');
  readonly tab = computed(() => this.picked() || (this.store.todayCount() ? 'today' : 'week'));

  setTab(id: string): void {
    this.picked.set(id);
  }
}
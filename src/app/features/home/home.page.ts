import { Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import {
  IonContent,
  IonRefresher,
  IonRefresherContent,
  ModalController,
  RefresherCustomEvent,
  ToastController,
  ViewWillEnter,
} from '@ionic/angular/standalone';
import { LucideAngularModule } from 'lucide-angular';
import { MainHeaderComponent } from '../../shared/main-header.component';
import { WeatherHeroComponent } from '../../shared/weather-hero.component';
import { Weather } from '../../core/weather';
import { pickProject, pickProjectTask } from '../../shared/project-picker';
import { TimeEntrySheet } from '../time/time-entry.sheet';
import { PickerService } from '../../shared/sheets/picker.service';
import { AuthService } from '../../core/auth.service';
import { OverlaysService } from '../../core/overlays.service';
import { TasksService } from '../../core/tasks.service';
import { TimerService } from '../../core/timer.service';
import { ProjectsService } from '../../core/projects.service';
import { ApiService } from '../../core/api.service';
import { Invoice, Task, TimeEntry, canUseArea, toNumber } from '../../core/models';
import { TimeEntriesService, entryMinutes, formatElapsed, formatMinutes, startOfWeek } from '../../core/time-entries.service';
import { MoneyService } from '../../core/money.service';
import { PeopleSheetService } from '../../shared/sheets/people-sheet.service';
import { AccountsSheetService } from '../../shared/sheets/accounts-sheet.service';
import { MyWeekPanelComponent } from './my-week-panel.component';
import { MyWeekService } from './my-week.service';
import { businessTodayKey, formatDay, getBusinessTimeZone, isDateOnlyBefore, localTime } from '../../core/dates';

/**
 * Home: what needs you right now across Manila, not just tasks. Greeting with weather, quick adds,
 * info tiles for your role, and My week (today, this week, waiting).
 * Mani is header search + tab bar only (no Home panel). See docs/HOME.md.
 */
@Component({
  selector: 'app-home',
  templateUrl: 'home.page.html',
  styleUrls: ['home.page.scss'],
  imports: [
    RouterLink,
    LucideAngularModule,
    MainHeaderComponent,
    WeatherHeroComponent,
    MyWeekPanelComponent,
    IonContent,
    IonRefresher,
    IonRefresherContent,
  ],
})
export class HomePage implements ViewWillEnter {
  private readonly auth = inject(AuthService);
  readonly overlays = inject(OverlaysService);
  readonly timer = inject(TimerService);
  private readonly tasksService = inject(TasksService);
  private readonly projects = inject(ProjectsService);
  private readonly api = inject(ApiService);
  private readonly picker = inject(PickerService);
  private readonly toasts = inject(ToastController);
  private readonly router = inject(Router);
  private readonly modals = inject(ModalController);

  private readonly money = inject(MoneyService);
  private readonly timeEntries = inject(TimeEntriesService);
  private readonly myWeek = inject(MyWeekService);
  private readonly peopleSheets = inject(PeopleSheetService);
  private readonly accountSheets = inject(AccountsSheetService);

  readonly weather = signal<Weather | null>(null);
  readonly invoices = signal<Invoice[] | null>(null);
  readonly unbilled = signal<Unbilled | null>(null);
  readonly weekEntries = signal<TimeEntry[] | null>(null);
  readonly tasksLoaded = signal(false);
  readonly tasks = signal<Task[]>([]);

  readonly greeting = computed(() => {
    const h = Number(localTime(new Date(), getBusinessTimeZone()).slice(0, 2));
    const part = h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
    const name = this.auth.currentUser()?.firstName;
    return name ? `${part}, ${name}` : part;
  });

  readonly dateLine = formatDay(businessTodayKey(), { weekday: 'long', month: 'long', day: 'numeric' });

  private can(area: string): boolean {
    return canUseArea(this.auth.currentUser(), area);
  }

  canAddPerson(): boolean {
    return this.can('contacts');
  }

  private readonly outstanding = computed(() => (this.invoices() ?? []).filter((i) => i.status === 'SENT'));
  private readonly overdueInvoices = computed(() => this.outstanding().filter((i) => isDateOnlyBefore(i.dueDate, isoToday())));
  private balance(i: Invoice): number {
    return toNumber(i.total) - toNumber(i.amountPaid);
  }

  private readonly overdueCount = computed(() => this.tasks().filter((t) => !t.isCompleted && t.dueOn && t.dueOn < isoToday()).length);

  /** Info tiles, only for areas your role can see. */
  readonly tiles = computed(() => {
    const out: { key: string; value: string; label: string; note?: string; alert?: boolean; link: string }[] = [];
    if (this.invoices()) {
      const owed = this.outstanding().reduce((s, i) => s + this.balance(i), 0);
      const late = this.overdueInvoices().reduce((s, i) => s + this.balance(i), 0);
      out.push({ key: 'owed', value: short(owed), label: 'Owed to you', note: late > 0 ? `${short(late)} overdue` : 'Nothing overdue', alert: late > 0, link: '/tabs/money' });
    }
    const u = this.unbilled();
    if (u) out.push({ key: 'unbilled', value: short(u.total), label: 'Unbilled work', note: `${Math.round(u.hours * 10) / 10} hrs`, link: '/tabs/money' });
    const week = this.weekEntries();
    if (week) {
      const now = this.timer.now();
      const total = week.reduce((s, e) => s + entryMinutes(e, now), 0);
      const billable = week.filter((e) => e.isBillable).reduce((s, e) => s + entryMinutes(e, now), 0);
      out.push({ key: 'hours', value: formatMinutes(total), label: 'Hours this week', note: total ? `${Math.round((billable / total) * 100)}% billable` : undefined, link: '/tabs/time' });
    }
    if (this.can('tasks') && this.tasksLoaded()) {
      out.push({ key: 'tasks', value: String(this.overdueCount()), label: 'Overdue tasks', alert: this.overdueCount() > 0, link: '/tabs/tasks' });
    }
    return out;
  });

  readonly elapsed = computed(() => {
    const r = this.timer.running();
    return r ? formatElapsed(r.startedAt, this.timer.now()) : '';
  });

  ionViewWillEnter(): void {
    this.myWeek.stampVisit();
    void this.load();
  }

  async refresh(event: RefresherCustomEvent): Promise<void> {
    await this.load();
    await event.target.complete();
  }

  async startTimer(): Promise<void> {
    try {
      const list = await firstValueFrom(this.projects.list());
      let project = await pickProject(this.picker, list);
      if (!project) return;
      if (!project.tasks?.length) {
        project = await firstValueFrom(this.projects.get(project.id));
      }
      const taskId = await pickProjectTask(this.picker, project);
      if ((project.tasks?.length ?? 0) > 0 && !taskId) return;
      const task = project.tasks?.find((t) => t.id === taskId);
      await this.timer.start(project.id, undefined, {
        projectTaskId: taskId ?? undefined,
        isBillable: task?.isBillable ?? project.isBillable,
      });
    } catch (err) {
      await this.toast((err as { error?: { message?: string } })?.error?.message ?? 'The timer did not start.');
    }
  }

  async stopTimer(): Promise<void> {
    try {
      const entry = await this.timer.stop();
      if (!entry) return;
      await this.openTimeEntry(entry);
    } catch {
      await this.toast('The timer did not stop. Try again.');
    }
  }

  private async openTimeEntry(entry: TimeEntry): Promise<void> {
    const modal = await this.modals.create({
      component: TimeEntrySheet,
      componentProps: { day: new Date(entry.startedAt), entry },
      presentingElement: document.querySelector('ion-router-outlet') ?? undefined,
    });
    await modal.present();
    const { role } = await modal.onDidDismiss();
    if (role === 'saved') void this.load();
  }

  async addTask(): Promise<void> {
    if (await this.overlays.addTask()) await this.load();
  }

  newExpense(): void {
    void this.router.navigate(['/tabs/expenses/new']);
  }

  async addPerson(): Promise<void> {
    await this.peopleSheets.openForm();
  }

  async addAccount(): Promise<void> {
    await this.accountSheets.openForm();
  }

  /** The in-app invoice builder (shared with crew invoices). */
  newInvoice(): void {
    void this.router.navigateByUrl('/tabs/invoices/new');
  }

  private async load(): Promise<void> {
    const me = this.auth.currentUser()?.id;
    const yearAgo = new Date(Date.now() - 365 * 86_400_000);
    await Promise.all([
      this.timer.refresh().catch(() => undefined),
      this.myWeek.load().catch(() => undefined),
      firstValueFrom(this.tasksService.mine(0))
        .then((t) => this.tasks.set(t))
        .catch(() => undefined)
        .finally(() => this.tasksLoaded.set(true)),
      firstValueFrom(this.api.get<Weather | { unavailable: true }>('/organization-profile/weather'))
        .then((w) => this.weather.set('unavailable' in w ? null : w))
        .catch(() => this.weather.set(null)),
      this.can('invoices')
        ? firstValueFrom(this.money.invoices())
            .then((list) => this.invoices.set(list))
            .catch(() => this.invoices.set(null))
        : Promise.resolve(),
      this.can('invoices')
        ? firstValueFrom(
            this.api.get<Unbilled>(
              `/invoices/unbilled-summary?mine=false&from=${encodeURIComponent(yearAgo.toISOString())}&to=${encodeURIComponent(new Date().toISOString())}`,
            ),
          )
            .then((u) => this.unbilled.set(u))
            .catch(() => this.unbilled.set(null))
        : Promise.resolve(),
      this.can('time') && me
        ? firstValueFrom(this.timeEntries.list({ userId: me, from: startOfWeek().toISOString(), to: new Date().toISOString() }))
            .then((list) => this.weekEntries.set(list))
            .catch(() => this.weekEntries.set(null))
        : Promise.resolve(),
    ]);
  }

  private async toast(message: string): Promise<void> {
    const t = await this.toasts.create({ message, duration: 2200, position: 'top' });
    await t.present();
  }
}

type Unbilled = {
  total: number;
  hours: number;
  clients: { clientId: string; clientName: string; hours: number; total: number }[];
};

function isoToday(): string {
  return businessTodayKey();
}

/** $12.4k style amounts for tiles. */
function short(n: number): string {
  const abs = Math.abs(n);
  if (abs >= 1000) return `$${(n / 1000).toFixed(abs >= 10000 ? 0 : 1)}k`;
  return `$${Math.round(n)}`;
}
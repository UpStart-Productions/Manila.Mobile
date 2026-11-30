import { Injectable, computed, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { TimeEntry } from './models';
import { TimeEntriesService } from './time-entries.service';
import { AuthService } from './auth.service';

/** The person's running timer, shared by Home and the Time tab. Ticks once a second while running. */
@Injectable({ providedIn: 'root' })
export class TimerService {
  readonly running = signal<TimeEntry | null>(null);
  readonly now = signal(Date.now());
  readonly isRunning = computed(() => !!this.running());
  private tick?: ReturnType<typeof setInterval>;

  constructor(
    private readonly entries: TimeEntriesService,
    private readonly auth: AuthService,
  ) {}

  /** Finds the running entry among today's and yesterday's (a timer can cross midnight). */
  async refresh(): Promise<TimeEntry[]> {
    const userId = this.auth.currentUser()?.id;
    const from = new Date(Date.now() - 2 * 86400000).toISOString();
    const list = await firstValueFrom(this.entries.list({ userId, from }));
    this.set(list.find((e) => !e.stoppedAt) ?? null);
    return list;
  }

  async start(projectId: string, description?: string, extra: { projectTaskId?: string; isBillable?: boolean } = {}): Promise<void> {
    this.set(await firstValueFrom(this.entries.start({ projectId, description, ...extra })));
  }

  /** Stops the running timer and returns the saved entry (with duration). */
  async stop(): Promise<TimeEntry | null> {
    const r = this.running();
    if (!r) return null;
    const entry = await firstValueFrom(this.entries.stop(r.id));
    this.set(null);
    return entry;
  }

  async restart(id: string): Promise<void> {
    this.set(await firstValueFrom(this.entries.restart(id)));
  }

  private set(entry: TimeEntry | null): void {
    this.running.set(entry);
    clearInterval(this.tick);
    if (entry) this.tick = setInterval(() => this.now.set(Date.now()), 1000);
  }
}

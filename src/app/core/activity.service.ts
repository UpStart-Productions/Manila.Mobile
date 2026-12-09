import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiService } from './api.service';

export type ActivityQueue = 'REPLY' | 'NEXT_STEP' | 'QUIET';

export interface QueueRow {
  queue: ActivityQueue;
  refKey: string;
  clientId: string | null;
  clientName: string | null;
  leadId?: string | null;
  contactId?: string | null;
  person: string | null;
  title: string;
  at: string | null;
  overdue?: boolean;
  dueToday?: boolean;
  owner?: string | null;
  interactionId?: string | null;
}

export interface ActivityQueues {
  counts: { reply: number; nextStep: number; nextStepDue: number; quiet: number; unfiled: number };
  thresholds: { needsReplyDays: number; goneQuietDays: number };
  reply: QueueRow[];
  nextStep: QueueRow[];
  quiet: QueueRow[];
  unfiled: { id: string }[];
}

/** Activity to-do queues (next steps, unfiled email). */
@Injectable({ providedIn: 'root' })
export class ActivityService {
  constructor(private readonly api: ApiService) {}

  queues(opts: { mine: boolean }): Observable<ActivityQueues> {
    return this.api.get<ActivityQueues>('/activity/queues', { mine: String(opts.mine) });
  }

  completeNextStep(clientId: string): Observable<unknown> {
    return this.api.post(`/activity/organizations/${clientId}/next-step/done`, {});
  }
}
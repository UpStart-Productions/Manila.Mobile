import { Injectable, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { ApiService } from './api.service';

/** Matches HELP_AGENT_HISTORY_LIMIT / _TEXT_MAX in Manila.Platform libs/shared help-agent.ts. */
const HISTORY_LIMIT = 10;
const HISTORY_TEXT_MAX = 4000;

export interface ManiAction {
  tool: string;
  title: string;
  confirm: string;
  args: Record<string, unknown>;
  status: 'pending' | 'running' | 'done' | 'failed' | 'dismissed';
  result?: string;
}

export interface ManiMessage {
  role: 'user' | 'assistant';
  text: string;
  lookups?: string[];
  actions?: ManiAction[];
  error?: boolean;
}

interface AskResponse {
  answer: string;
  lookups?: string[];
  actions?: Array<Omit<ManiAction, 'status'>>;
  reports?: Array<{ title: string }>;
}

/**
 * Mani, the Manila assistant, on the phone. Same help agent as the web app's guide
 * (POST /help-agent/ask); the conversation lives for the app session.
 */
@Injectable({ providedIn: 'root' })
export class ManiService {
  readonly messages = signal<ManiMessage[]>([]);
  readonly thinking = signal(false);

  constructor(private readonly api: ApiService) {}

  async ask(text: string, pageTitle: string): Promise<void> {
    const message = text.trim();
    if (!message || this.thinking()) return;
    const history = this.messages()
      .filter((m) => !m.error)
      .slice(-HISTORY_LIMIT)
      .map((m) => ({ role: m.role, text: m.text.slice(0, HISTORY_TEXT_MAX) }));

    this.messages.update((list) => [...list, { role: 'user', text: message }]);
    this.thinking.set(true);
    try {
      const res = await firstValueFrom(
        this.api.post<AskResponse>('/help-agent/ask', {
          message,
          history,
          page: { route: '/mobile', title: pageTitle.slice(0, 120) },
        }),
      );
      const reportNote = res.reports?.length
        ? `\n\n_Reports open in Manila on the web: ${res.reports.map((r) => r.title).join(', ')}._`
        : '';
      this.messages.update((list) => [
        ...list,
        {
          role: 'assistant',
          text: res.answer + reportNote,
          ...(res.lookups?.length ? { lookups: res.lookups } : {}),
          ...(res.actions?.length ? { actions: res.actions.map((a) => ({ ...a, status: 'pending' as const })) } : {}),
        },
      ]);
    } catch (err) {
      this.messages.update((list) => [...list, { role: 'assistant', text: errorText(err), error: true }]);
    } finally {
      this.thinking.set(false);
    }
  }

  /** Run a change Mani proposed, only after the person taps Confirm. */
  async runAction(messageIndex: number, actionIndex: number): Promise<void> {
    const action = this.messages()[messageIndex]?.actions?.[actionIndex];
    if (!action || action.status !== 'pending') return;
    this.patchAction(messageIndex, actionIndex, { status: 'running' });
    try {
      const res = await firstValueFrom(
        this.api.post<{ result?: string; isError?: boolean }>('/help-agent/actions/run', {
          tool: action.tool,
          args: action.args,
        }),
      );
      this.patchAction(messageIndex, actionIndex, {
        status: res.isError ? 'failed' : 'done',
        result: res.result,
      });
    } catch (err) {
      this.patchAction(messageIndex, actionIndex, { status: 'failed', result: errorText(err) });
    }
  }

  dismissAction(messageIndex: number, actionIndex: number): void {
    this.patchAction(messageIndex, actionIndex, { status: 'dismissed' });
  }

  clear(): void {
    this.messages.set([]);
  }

  private patchAction(mi: number, ai: number, patch: Partial<ManiAction>): void {
    this.messages.update((list) =>
      list.map((m, i) =>
        i !== mi || !m.actions ? m : { ...m, actions: m.actions.map((a, j) => (j === ai ? { ...a, ...patch } : a)) },
      ),
    );
  }
}

function errorText(err: unknown): string {
  const e = err as { status?: number; error?: { message?: string } } | null;
  if (e?.status === 0) return "I can't reach Manila right now. Check your connection and try again.";
  if (e?.status === 404) return e.error?.message ?? "Mani isn't set up for this workspace yet.";
  return e?.error?.message ?? 'Something went wrong. Try again.';
}

import type { Person } from '../../core/models';

export type MyWeekBadgeTone = 'success' | 'info' | 'warn' | 'danger' | 'secondary';

export type MyWeekNav =
  | { kind: 'route'; path: string[] }
  | { kind: 'web'; path: string; query?: Record<string, string> }
  | { kind: 'pipeline'; leadId: string };

export type MyWeekRow = {
  key: string;
  title: string;
  subtitle?: string;
  icon: string;
  nav?: MyWeekNav | null;
  person?: Person | null;
  badge?: { label: string; tone: MyWeekBadgeTone; hint?: string };
  action?: { label: string; nav: MyWeekNav; primary?: boolean };
  done?: () => Promise<void>;
  isNew?: boolean;
};
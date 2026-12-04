import { SearchResultItem } from './models';

export const WEB_APP_URL = 'https://hq.yourmanila.app';

/** In-app route for a search hit, or null when that record type is not in the app yet. */
export function routeForRecord(item: Pick<SearchResultItem, 'type' | 'id' | 'projectId'>): string[] | null {
  switch (item.type) {
    case 'client':
      return ['/tabs/accounts', item.id];
    case 'contact':
      return null;
    case 'project':
      return ['/tabs/projects', item.id];
    case 'task':
      return item.projectId ? ['/tabs/projects', item.projectId] : ['/tabs/tasks'];
    case 'invoice':
      return ['/tabs/invoices', item.id];
    case 'timeEntry':
      return ['/tabs/time'];
    case 'expense':
      return ['/tabs/expenses', item.id];
    default:
      return null;
  }
}

export const RECORD_ICONS: Record<string, string> = {
  client: 'building-2',
  contact: 'user-round',
  project: 'folder-open',
  task: 'circle-check',
  timeEntry: 'clock',
  expense: 'receipt',
  invoice: 'file-text',
  form: 'clipboard-list',
  formResponse: 'clipboard-list',
  lead: 'workflow',
  booking: 'calendar-check',
  visit: 'calendar-clock',
  user: 'user-round',
};

import { SearchResultItem } from './models';

export const WEB_APP_URL = 'https://hq.yourmanila.app';

/** In-app route for a search hit or link, or null when that kind of record only opens on the web. */
export function routeForRecord(item: Pick<SearchResultItem, 'type' | 'id' | 'projectId'>): string[] | null {
  switch (item.type) {
    case 'client':
      return ['/accounts', item.id];
    case 'project':
      return ['/projects', item.id];
    case 'task':
      return item.projectId ? ['/projects', item.projectId] : ['/tabs/tasks'];
    case 'invoice':
      return ['/invoices', item.id];
    case 'timeEntry':
      return ['/tabs/time'];
    case 'expense':
      return ['/tabs/money'];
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

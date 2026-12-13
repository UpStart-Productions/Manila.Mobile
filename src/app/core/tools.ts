/** Tools in the More grid. `route` opens in the app; otherwise opens a placeholder until mobile work ships. */
export interface ToolDef {
  key: string;
  label: string;
  icon: string;
  area: string;
  route?: string;
  /** Path in Manila on the web (hq.yourmanila.app). */
  webPath: string;
  blurb: string;
}

export const TOOLS: ToolDef[] = [
  {
    key: 'contacts',
    label: 'People',
    icon: 'users',
    area: 'contacts',
    route: '/tabs/people',
    webPath: '/people',
    blurb: 'Everyone you work with, across accounts.',
  },
  {
    key: 'projects',
    label: 'Projects',
    icon: 'folder-kanban',
    area: 'projects',
    route: '/tabs/projects',
    webPath: '/projects',
    blurb: 'Projects and their tasks.',
  },
  {
    key: 'pipeline',
    label: 'Pipeline',
    icon: 'workflow',
    area: 'pipeline',
    webPath: '/pipeline',
    blurb: 'Leads and deals by stage.',
  },
  {
    key: 'inbox',
    label: 'Inbox',
    icon: 'inbox',
    area: 'inbox',
    webPath: '/activity?tab=todo&queue=unfiled',
    blurb: 'Captured email and messages waiting to be filed.',
  },
  {
    key: 'bookings',
    label: 'Appointments',
    icon: 'calendar-check',
    area: 'bookings',
    route: '/tabs/bookings',
    webPath: '/bookings',
    blurb: 'Appointments people booked with you.',
  },
  {
    key: 'properties',
    label: 'Properties',
    icon: 'map-pin-house',
    area: 'stays',
    route: '/tabs/properties',
    webPath: '/properties',
    blurb: 'Rental properties, booking calendar and services.',
  },
  {
    key: 'schedule',
    label: 'Schedule',
    icon: 'calendar-clock',
    area: 'schedule',
    webPath: '/schedule',
    blurb: 'Services and the team calendar.',
  },
  {
    key: 'forms',
    label: 'Forms',
    icon: 'clipboard-list',
    area: 'forms',
    webPath: '/forms',
    blurb: 'Forms and their responses.',
  },
  {
    key: 'reports',
    label: 'Reports',
    icon: 'chart-column',
    area: 'reports',
    webPath: '/reports',
    blurb: 'Time, money and work reports.',
  },
];
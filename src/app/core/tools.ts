/** Tools shown in the More grid (in-app routes only). */
export interface ToolDef {
  key: string;
  label: string;
  icon: string;
  area: string;
  route: string;
}

export const TOOLS: ToolDef[] = [
  { key: 'accounts', label: 'Accounts', icon: 'building-2', area: 'clients', route: '/tabs/accounts' },
  { key: 'projects', label: 'Projects', icon: 'folder-kanban', area: 'projects', route: '/tabs/projects' },
];
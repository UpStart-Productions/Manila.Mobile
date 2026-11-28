// Mirrors the response shapes of the Manila API (Manila.Platform/api).
// Keep in sync by hand when those endpoints change.

export interface CurrentUser {
  id: string;
  email: string;
  firstName: string | null;
  lastName: string | null;
  name: string;
  avatarUrl: string | null;
  role: string;
  tenantId: string | null;
  isSuper: boolean;
  roleName: string | null;
}

export type AccountJourney = 'PROSPECT' | 'CLIENT' | 'NONE';

/** GET /clients ("Accounts" in the Manila UI). */
export interface Account {
  id: string;
  name: string;
  code: string;
  email: string | null;
  phone: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  zip: string | null;
  website: string | null;
  notes: string | null;
  category: string | null;
  journey: AccountJourney;
  isActive: boolean;
  lastContactAt: string | null;
}

/** GET /projects and GET /projects/:id. */
export interface Project {
  id: string;
  clientId: string | null;
  name: string;
  description: string | null;
  color: string | null;
  icon: string | null;
  isBillable: boolean;
  isActive: boolean;
  inTaskManager: boolean;
  client?: { id: string; name: string; code: string } | null;
}

export interface Person {
  id: string;
  name: string;
  avatarUrl: string | null;
}

/** Task summaries from /tm/my-tasks and /tm/projects/:id/tasks. */
export interface Task {
  id: string;
  projectId: string;
  sectionId: string | null;
  parentTaskId: string | null;
  name: string;
  assignee: Person | null;
  dueOn: string | null;
  dueAt: string | null;
  isCompleted: boolean;
  completedAt: string | null;
  subtaskCount: number;
  completedSubtaskCount: number;
  commentCount: number;
  attachmentCount: number;
  project?: { id: string; name: string; color: string | null; icon: string | null };
  parent?: { id: string; name: string } | null;
}

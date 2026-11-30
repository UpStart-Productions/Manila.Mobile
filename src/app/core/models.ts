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
  /** Area -> 'own' | 'all' for role USER; admins can use every area. */
  permissions?: Record<string, string>;
  /** Optional modules switched on for the tenant (e.g. bookings). */
  modules?: string[];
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
  /** Billing tasks for time (Design, Development…), from GET /projects. */
  tasks?: { id: string; name: string; isBillable: boolean }[];
}

export interface Person {
  id: string;
  name: string;
  avatarUrl: string | null;
  /** Present on /tm/projects/:id/people. */
  email?: string;
  isGuest?: boolean;
}

/** GET /contacts (People in the Manila UI). */
export interface Contact {
  id: string;
  firstName: string;
  lastName: string | null;
  title: string | null;
  phone: string | null;
  linkedInUrl?: string | null;
  personalUrl?: string | null;
  avatarUrl: string | null;
  notes: string | null;
  tags: string[];
  emails: { email: string; isPrimary: boolean }[];
  accountLinks: {
    clientId: string;
    role: string | null;
    client: { id: string; name: string };
  }[];
}

export function contactName(c: Pick<Contact, 'firstName' | 'lastName'>): string {
  return [c.firstName, c.lastName].filter(Boolean).join(' ');
}

export type BookingStatus = 'CONFIRMED' | 'CANCELLED';

/** GET /booking/admin/bookings */
export interface Booking {
  id: string;
  startAt: string;
  endAt: string;
  createdAt: string;
  status: BookingStatus;
  guestName: string;
  guestEmail: string;
  guestOrg: string | null;
  guestMessage?: string | null;
  bookingType: { id: string; slug: string; name: string; brand: string | null } | null;
  lead: { id: string; organization: string; stage: string } | null;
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
  createdAt?: string;
}

/** GET /time-entries. durationMin is null while the timer runs (stoppedAt null). */
export interface TimeEntry {
  id: string;
  userId: string;
  projectId: string | null;
  clientId: string | null;
  description: string | null;
  startedAt: string;
  stoppedAt: string | null;
  durationMin: number | null;
  isBillable: boolean;
  project?: { id: string; name: string; client?: { id: string; name: string } | null } | null;
  client?: { id: string; name: string } | null;
  task?: { id: string; name: string } | null;
  projectTaskId?: string | null;
  projectTask?: { id: string; name: string; isBillable: boolean } | null;
}

export type InvoiceStatus = 'DRAFT' | 'SENT' | 'PAID' | 'VOID';

/** GET /invoices. Money fields arrive as strings (Prisma Decimal); use toNumber(). */
export interface Invoice {
  id: string;
  clientId: string;
  displayNumber: string;
  status: InvoiceStatus;
  issueDate: string;
  dueDate: string | null;
  total: string | number;
  amountPaid: string | number | null;
  paidAt: string | null;
  sentAt: string | null;
  client?: { id: string; name: string; code: string } | null;
}

/** GET /expenses. */
export interface Expense {
  id: string;
  userId: string;
  projectId: string | null;
  description: string;
  amount: string | number;
  category: string | null;
  incurredAt: string;
  isReimbursable: boolean;
  isBillable: boolean;
  receiptUrl: string | null;
  project?: { id: string; name: string; client?: { id: string; name: string } | null } | null;
}

export interface ExpenseCategory {
  id: string;
  name: string;
}

export type SearchResultType =
  | 'client'
  | 'contact'
  | 'project'
  | 'task'
  | 'timeEntry'
  | 'expense'
  | 'form'
  | 'formResponse'
  | 'invoice'
  | 'lead'
  | 'booking'
  | 'visit'
  | 'user'
  | string;

/** GET /search?q= */
export interface SearchResultItem {
  type: SearchResultType;
  id: string;
  label: string;
  detail: string;
  meta: string | null;
  status?: string;
  clientId?: string | null;
  projectId?: string | null;
}

export interface SearchResultGroup {
  label: string;
  type: SearchResultType;
  items: SearchResultItem[];
}

/** GET /notifications */
export interface AppNotification {
  id: string;
  type: string;
  title: string;
  body: string | null;
  meta: Record<string, unknown> | null;
  readAt: string | null;
  createdAt: string;
}

export function toNumber(value: string | number | null | undefined): number {
  if (value == null) return 0;
  const n = typeof value === 'number' ? value : parseFloat(value);
  return Number.isFinite(n) ? n : 0;
}

export function money(value: string | number | null | undefined): string {
  return toNumber(value).toLocaleString(undefined, { style: 'currency', currency: 'USD' });
}

/** Mirrors areaLevel() in Manila.Platform libs/shared permissions.ts. */
export function canUseArea(user: CurrentUser | null, area: string): boolean {
  if (!user) return false;
  if (area === 'bookings' && user.modules && !user.modules.includes('bookings')) return false;
  if (user.role === 'ADMIN' || user.isSuper) return true;
  if (user.role !== 'USER') return false;
  return !!user.permissions?.[area];
}

export interface TaskComment {
  id: string;
  taskId: string;
  kind: 'COMMENT' | string;
  /** HTML from the web editor, or a system line for activity kinds. */
  body: string;
  author: Person | null;
  authorLabel: string | null;
  editedAt: string | null;
  createdAt: string;
}

export interface TaskAttachment {
  id: string;
  fileName: string;
  url: string | null;
  mimeType: string | null;
  createdAt: string;
}

/** GET /tm/tasks/:id */
export interface TaskDetail extends Task {
  description: string | null;
  section: { id: string; name: string } | null;
  parent: { id: string; name: string } | null;
  createdBy: Person | null;
  completedBy: Person | null;
  followers: Person[];
  isFollowing: boolean;
  attachments: TaskAttachment[];
  comments: TaskComment[];
  subtasks: Task[];
  permissions: { canEdit: boolean; canComment: boolean };
}

export interface TaskSection {
  id: string;
  name: string;
  sortOrder: number;
}

/** GET /tm/projects/:id (Tasks view of a project). */
export interface TmProject {
  id: string;
  name: string;
  color: string | null;
  client: { id: string; name: string } | null;
  sections: TaskSection[];
  members: (Person & { memberRole: string })[];
  permissions: { canEdit: boolean; canComment: boolean };
}

/** GET /tm/projects (projects with Tasks turned on). */
export interface TmProjectSummary {
  id: string;
  name: string;
  color: string | null;
  /** Lucide icon name (kebab-case), as set on the web. */
  icon: string | null;
  isActive: boolean;
  client: { id: string; name: string } | null;
  openTaskCount: number;
}

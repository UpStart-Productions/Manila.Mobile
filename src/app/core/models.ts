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
  /** Built-in role key in this workspace (member, guest, crew); null for admins. Picks the app's shell (core/shell.ts). */
  roleKey?: string | null;
  /** What the person's rate pays for on their own invoices: an hour, or one finished visit. */
  payUnit?: 'HOUR' | 'VISIT';
  /** Area -> 'own' | 'all' for role USER; admins can use every area. */
  permissions?: Record<string, string>;
  /** Optional modules switched on for the tenant (e.g. bookings). */
  modules?: string[];
  /** The business's time zone (IANA). Kept by core/dates.ts for "today" and moments. */
  timeZone?: string | null;
}

export type AccountJourney = 'PROSPECT' | 'CLIENT' | 'NONE';

/** CRM dimensions on GET /clients (tags, services, …). */
export interface AccountDimensions {
  tags?: string[];
  services?: string[];
  products?: string[];
  focus?: string[];
}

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
  /** Normalized from API `dimensions.tags`. */
  tags: string[];
}

/** Raw GET /clients row before tag normalization. */
export type AccountApi = Omit<Account, 'tags'> & { dimensions?: AccountDimensions };

/** GET /projects and GET /projects/:id. */
export interface ProjectContact {
  id: string;
  contactId: string | null;
  firstName: string;
  lastName: string;
  title?: string;
  phone?: string;
  email?: string;
  avatarUrl: string | null;
  sortOrder?: number;
}

export interface ProjectArtifact {
  id: string;
  type: 'FILE' | 'LINK' | 'NOTE';
  title: string;
  fileUrl?: string | null;
  mimeType?: string | null;
  url?: string | null;
  content?: string | null;
  createdAt: string;
}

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
  contacts?: ProjectContact[];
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

export interface ProjectTeamMember extends Person {
  isLead?: boolean;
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
/** A person on an invoice (GET /invoices createdBy, GET /invoices/:id attribution.createdBy). */
export interface InvoicePerson {
  id: string;
  email?: string | null;
  firstName?: string | null;
  lastName?: string | null;
  name?: string | null;
  avatarUrl?: string | null;
}

export interface Invoice {
  id: string;
  clientId: string | null;
  displayNumber: string;
  status: InvoiceStatus;
  issueDate: string;
  dueDate: string | null;
  total: string | number;
  amountPaid: string | number | null;
  paidAt: string | null;
  sentAt: string | null;
  billToName?: string | null;
  /** CLIENT: the business bills a client (money in). TENANT: a person bills the business (money out for admins). */
  billTo?: InvoiceBillTo;
  createdById?: string | null;
  /** Who made it; on a bill to the business, the person who gets paid. */
  createdBy?: InvoicePerson | null;
  client?: { id: string; name: string; code: string } | null;
  lineItems?: {
    projectId?: string | null;
    project?: { name: string; client?: { name: string } | null } | null;
  }[];
}

/** GET /expenses. */
export interface ExpenseInvoiceRef {
  id: string;
  displayNumber: string;
  status: string;
}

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
  notes?: string | null;
  billingStatus?: 'UNBILLED' | 'INVOICED' | 'PAID' | null;
  reimbursementStatus?: 'NOT_SUBMITTED' | 'SUBMITTED' | 'REIMBURSED' | null;
  billingInvoice?: ExpenseInvoiceRef | null;
  reimbursementInvoice?: ExpenseInvoiceRef | null;
  project?: { id: string; name: string; client?: { id: string; name: string } | null } | null;
}

export interface ExpenseCategory {
  id: string;
  name: string;
  /** Lucide icon name from admin (e.g. car, utensils). */
  icon: string | null;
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
  if (area === 'stays' && user.modules && !user.modules.includes('str')) return false;
  if (user.role === 'ADMIN' || user.isSuper) return true;
  if (user.role !== 'USER') return false;
  return !!user.permissions?.[area];
}

export interface TaskCommentReaction {
  emoji: string;
  count: number;
  /** The signed-in person has this reaction on the comment. */
  mine: boolean;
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
  reactions?: TaskCommentReaction[];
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

// ── Visits (Schedule; turnover cleanings with the short-term rental module) ──

export type VisitStatus = 'SCHEDULED' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED';

export interface VisitPerson {
  id: string;
  name: string;
  email: string;
  avatarUrl: string | null;
  title?: string | null;
  phone?: string | null;
}

/** GET /visits. Planned start and end; actual times once done. */
export interface Visit {
  id: string;
  clientId: string;
  clientName: string;
  /** Null: an open visit nobody has yet. */
  teamMember: VisitPerson | null;
  visitType: { id: string; name: string };
  startAt: string;
  endAt: string;
  status: VisitStatus;
  notes: string | null;
  startedAt: string | null;
  endedAt: string | null;
  durationMin: number | null;
  allDay?: boolean;
  timezone?: string;
  /** Set when the service follows a stay (a turnover from OwnerRez, or one linked to a stay when it was added). */
  turnoverStayId?: string | null;
}

export type FormFieldType =
  | 'TEXT'
  | 'LONG_TEXT'
  | 'NUMBER'
  | 'CURRENCY'
  | 'PHONE'
  | 'SSN'
  | 'DATE'
  | 'SINGLE_SELECT'
  | 'MULTI_SELECT'
  | 'CHECKBOX'
  | 'TOGGLE'
  | 'FILE'
  | 'CONTENT'
  | 'GROUP'
  | 'BUTTON_BAR'
  | 'MEASUREMENT'
  | 'PHOTO'
  | 'ATTESTATION';

/** A Button bar button's color (Platform FORM_BUTTON_COLORS). */
export type FormButtonColor = 'green' | 'red' | 'amber' | 'gray' | 'blue';

/** A question on a form. CONTENT is a text block (its name is formatted text) and takes no answer. */
export interface FormField {
  id: string;
  name: string;
  type: FormFieldType;
  /** Button bars add value, color and fails (picking it counts as a failure). */
  options: { id: string; label: string; value?: string; color?: FormButtonColor; fails?: boolean }[];
  required: boolean;
  multiple?: boolean;
  /** Shown under the question. */
  helpText?: string | null;
  /** Button bar / Measurement: a failing answer needs a comment, a photo, or both. */
  commentOnFail?: boolean;
  photoOnFail?: boolean;
  /** Measurement: the unit and OK range (outside it fails). */
  measurement?: { unit: string; min: number | null; max: number | null } | null;
  /** Attestation: the statement people tick to confirm. */
  attestationText?: string | null;
}

/** The comment and photos on a failing answer. */
export interface FormAnswerNote {
  comment?: string;
  photos?: FormFileRef[];
}

export interface FormSection {
  id: string;
  name: string;
  description?: string | null;
  fields: FormField[];
}

/** An uploaded file in an answer (POST /form-files/forms/:formId). */
export interface FormFileRef {
  key: string;
  name: string;
  size: number;
  type: string;
}

/** A checklist (form attached to the visit's type) and this visit's answers. */
/** How a form shows its sections (Manila form Settings > Layout). */
export type FormLayout = 'page' | 'steps' | 'questions' | 'accordion' | 'tabs';

export interface VisitLogForm {
  formId: string;
  formName: string;
  /** Missing from older servers: all on one page. */
  layout?: FormLayout;
  /** Null until the first answer is saved. */
  recordId: string | null;
  /** Null: not finished yet. */
  submittedAt: string | null;
  sections: FormSection[];
  values: Record<string, unknown>;
  /** fieldId -> the comment and photos on a failing answer. */
  notes?: Record<string, FormAnswerNote>;
  /** Set when the form locks on submit: it can't be changed or reopened. */
  lockedAt?: string | null;
}

/** The rental property on a visit: never guest names or notes. */
export interface VisitProperty {
  photoUrl: string | null;
  address: string | null;
  propertyType: string | null;
  checkOutTime: string;
  nextCheckIn: { date: string; time: string; partySize: number | null } | null;
  /** When missing (older API), the app resolves via GET /stays. */
  occupied?: boolean;
}

/** flat: paid once for the visit; its timesheet hours are the plan (plannedMin). */
export interface VisitPay {
  flat: boolean;
  amount: number | null;
  plannedMin: number;
}

/** GET /visits/:id. */
export interface VisitDetail extends Visit {
  forms: VisitLogForm[];
  timeEntryId: string | null;
  invoiced: boolean;
  canWork: boolean;
  canClaim?: boolean;
  property?: VisitProperty | null;
  pay?: VisitPay | null;
  /** The property's guide for crew (only crew-visible entries). */
  guide?: PropertyGuideItem[];
}

// ── Invoice builder (GET /invoices/preview, POST /invoices) ──

/** CLIENT: the business bills a client. TENANT: a person (crew, contractor) bills the business for their own work. */
export type InvoiceBillTo = 'CLIENT' | 'TENANT';

export interface InvoicePreviewLine {
  projectId: string | null;
  description: string;
  quantity: number;
  unitPrice: number;
  amount: number;
  timeEntryIds: string[];
  expenseIds?: string[];
  startedAt: string;
  /** hour = logged time; unit = flat per visit (payUnits) or expense. */
  measure?: 'hour' | 'unit';
}

export interface InvoicePreview {
  period: { from: string; to: string; label: string };
  projects: { projectId: string | null; projectName: string; lines: InvoicePreviewLine[]; subtotal: number }[];
  expenses: InvoicePreviewLine[];
  subtotal: number;
  canGenerate: boolean;
  missingRates: { entryId: string; projectName: string; taskName: string | null; startedAt: string }[];
}

export interface InvoiceLinePayload {
  projectId?: string;
  description: string;
  quantity: number;
  unitPrice: number;
  sortOrder?: number;
  timeEntryIds?: string[];
  expenseIds?: string[];
}

// ── Property guide and messages (rental properties) ──

/** Where something is or how something works at a rental property. */
export interface PropertyGuideItem {
  id?: string;
  topic: string;
  /** Lucide icon name (kebab-case), or null. */
  icon: string | null;
  body: string | null;
  photoUrl: string | null;
  /** Crew on the property see it (crew are only ever sent these). False = admins only. */
  crewVisible?: boolean;
  /** Meant for guests too (the guest-facing Guest Guide). */
  guestVisible?: boolean;
  /** A standard entry's kind (wifi, check_in, house_rules…), or null for the owner's own entry. */
  kind?: string | null;
  /** A standard entry's values by field key (wifi: network, password…). */
  fields?: Record<string, string>;
}

/** Someone in a property's message topics. */
export interface PropertyPerson {
  id: string;
  name: string;
  email: string;
  avatarUrl: string | null;
  isCrew: boolean;
  /** Admin, or the role's name (Member, Crew…). */
  role: string;
}

/**
 * A topic in a rental property's messages: a titled thread, like Slack. You only see the topics you started or were
 * tagged in. Urgent topics stay open until someone resolves them; other topics never need closing.
 */
export interface PropertyTopic {
  id: string;
  clientId: string;
  clientName: string;
  title: string;
  urgent: boolean;
  resolvedAt: string | null;
  resolvedBy: string | null;
  visit: { id: string; label: string; startAt: string } | null;
  createdBy: PropertyPerson | null;
  participants: PropertyPerson[];
  lastMessage: { authorName: string | null; preview: string; createdAt: string } | null;
  lastMessageAt: string;
  messageCount: number;
  unread: boolean;
  /** Messages from others since you last opened it. */
  unreadCount: number;
  /** Urgent and not resolved. */
  needsAttention: boolean;
  /** You're in it. Admins also see topics they're not in. */
  inTopic: boolean;
  taskId: string | null;
  canManage: boolean;
}

/** One message in a topic. */
export interface PropertyMessage {
  id: string;
  topicId: string;
  author: PropertyPerson | null;
  /** HTML (may hold @mentions). */
  body: string;
  photos: string[];
  createdAt: string;
  editedAt: string | null;
  canEdit: boolean;
}

export interface PropertyTopicDetail extends PropertyTopic {
  messages: PropertyMessage[];
}

/**
 * Messages (the chat icon beside the bell): every conversation that expects a quick reply. Same as the web app.
 *  - direct: one-on-one or a small group someone picked; no property, no title.
 *  - service: the one thread about a service at a property; the person doing it is always in it.
 *  - topic: an older titled thread at a property with no service.
 * Only the people in a conversation see it; admins can read every one (notified only when tagged).
 */
export type ConversationKind = 'direct' | 'service' | 'topic';

export interface Conversation extends Omit<PropertyTopic, 'clientId' | 'clientName'> {
  kind: ConversationKind;
  /** Its property (services, older topics); null in a direct message. */
  clientId: string | null;
  clientName: string | null;
  /** What to call it: the other people (direct), the service, or the older topic's title. */
  name: string;
}

/** A message. label: the title of an older topic this message started. */
export interface ConversationMessage extends PropertyMessage {
  label: string | null;
}

export interface ConversationDetail extends Conversation {
  messages: ConversationMessage[];
  /** When each person last opened it, for "Seen" under your latest message. */
  readers: { person: PropertyPerson; lastReadAt: string | null }[];
}

/** GET /pipelines — board names and lanes (to label a card). */
export interface PipelineBoard {
  id: string;
  name: string;
  stages: { id: string; name: string }[];
}

/** GET /leads/:id — pipeline card (My week next-step modal). */
export interface PipelineCard {
  id: string;
  organization: string;
  stage: string;
  nextAction: string | null;
  nextActionDate: string | null;
  primaryContact: string | null;
  email: string | null;
  phone: string | null;
  estimatedValue: number | null;
  source: string | null;
  category: string | null;
  clientId: string | null;
  client?: { id: string; name: string } | null;
  website: string | null;
  lastContactDate: string | null;
  expectedCloseDate?: string | null;
  warmConnection?: string | null;
  pipelineId?: string | null;
  /** Lane id (same field as the web board's `stageId`). */
  stageId?: string | null;
  pipeline?: { id: string; name: string } | null;
  pipelineStage?: { id: string; name: string } | null;
}

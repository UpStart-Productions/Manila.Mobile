import type { CurrentUser, InvoicePreviewLine, InvoiceStatus } from '../../core/models';
import { toNumber } from '../../core/models';

export type InvoiceAccessSnapshot = {
  status: InvoiceStatus;
  createdById?: string | null;
  createdBy?: { id: string } | null;
};

export function isTenantAdmin(user: CurrentUser | null): boolean {
  return !!user && (user.role === 'ADMIN' || user.isSuper);
}

export function isInvoiceCreator(user: CurrentUser | null, invoice: InvoiceAccessSnapshot): boolean {
  if (!user) return false;
  const creatorId = invoice.createdById ?? invoice.createdBy?.id ?? null;
  return !!creatorId && creatorId === user.id;
}

/** Send, edit, or delete a draft: workspace admin or whoever created it. */
export function canManageDraftInvoice(user: CurrentUser | null, invoice: InvoiceAccessSnapshot): boolean {
  return invoice.status === 'DRAFT' && (isTenantAdmin(user) || isInvoiceCreator(user, invoice));
}

export function canEditInvoice(user: CurrentUser | null, invoice: InvoiceAccessSnapshot): boolean {
  return canManageDraftInvoice(user, invoice);
}

export function canSendInvoice(user: CurrentUser | null, invoice: InvoiceAccessSnapshot): boolean {
  return canManageDraftInvoice(user, invoice);
}

/** Hard-delete: drafts (creator or admin), or voided invoices (admin). Sent and paid must be unsent or voided on the web first. */
export function canDeleteInvoice(user: CurrentUser | null, invoice: InvoiceAccessSnapshot): boolean {
  if (!user) return false;
  if (invoice.status === 'DRAFT') return canManageDraftInvoice(user, invoice);
  if (invoice.status === 'VOID') return isTenantAdmin(user);
  return false;
}

export type InvoiceLineDetail = {
  projectId?: string | null;
  description: string;
  quantity: string | number;
  unitPrice: string | number;
  amount: string | number;
  timeEntryIds?: string[];
  expenseIds?: string[];
};

/** Map GET /invoices/:id line items into builder rows. */
export function invoiceLinesToPreviewLines(lines: InvoiceLineDetail[], issueDate: string): InvoicePreviewLine[] {
  return lines.map((li) => ({
    projectId: li.projectId ?? null,
    description: li.description,
    quantity: toNumber(li.quantity),
    unitPrice: toNumber(li.unitPrice),
    amount: toNumber(li.amount),
    timeEntryIds: li.timeEntryIds ?? [],
    expenseIds: li.expenseIds ?? [],
    startedAt: issueDate.slice(0, 10),
  }));
}

export function isWorkLine(l: InvoicePreviewLine): boolean {
  return !(l.expenseIds?.length);
}
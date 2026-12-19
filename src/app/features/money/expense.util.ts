import type { Expense } from '../../core/models';
import { formatDay } from '../../core/dates';

/** Swipe-delete and sheet delete: locked once the expense is on an invoice. */
export function expenseCanDelete(e: Pick<Expense, 'billingInvoice' | 'reimbursementInvoice'>): boolean {
  return !e.billingInvoice && !e.reimbursementInvoice;
}

/** Where an expense you'll be paid back for stands, in plain words: "Not invoiced yet", "On INV-0002", "Paid back". */
export function expenseStatusLabel(e: Pick<Expense, 'reimbursementStatus' | 'reimbursementInvoice' | 'billingInvoice'>): string {
  if (e.reimbursementStatus === 'REIMBURSED') return 'Paid back';
  const inv = e.reimbursementInvoice ?? e.billingInvoice;
  if (inv) return `On ${inv.displayNumber}`;
  return 'Not invoiced yet';
}

/** Chip colour for that status: waiting (warn), on an invoice (muted), paid back (success). */
export function expenseStatusChipClass(e: Pick<Expense, 'reimbursementStatus' | 'reimbursementInvoice' | 'billingInvoice'>): string {
  if (e.reimbursementStatus === 'REIMBURSED') return 'manila-chip--success';
  if (e.reimbursementInvoice || e.billingInvoice) return 'manila-chip--muted';
  return 'manila-chip--warn';
}

/** "Fri, Dec 18, 2026": an expense date is a day (date-only), shown by that day. */
export function expenseDateLabel(incurredAt: string): string {
  return formatDay(incurredAt, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
}

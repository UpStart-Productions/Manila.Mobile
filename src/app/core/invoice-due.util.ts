/** Unpaid invoice overdue or due soon — matches Manila Platform invoice-status.util. */
import { businessTodayKey, isDateOnlyBefore } from './dates';

export function isUnpaidInvoiceStatus(status: string): boolean {
  return status !== 'PAID' && status !== 'VOID';
}

/** Overdue when the due day (a date-only value) is before today on the business's calendar. */
export function invoiceDueFlag(dueDate: string | null | undefined, status: string, asOf = new Date()): 'overdue' | 'due' | null {
  if (!dueDate || !isUnpaidInvoiceStatus(status)) return null;
  if (isDateOnlyBefore(dueDate, businessTodayKey(asOf))) return 'overdue';
  return null;
}

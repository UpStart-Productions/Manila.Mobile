/** Unpaid invoice overdue or due soon — matches Manila Platform invoice-status.util. */

export function isUnpaidInvoiceStatus(status: string): boolean {
  return status !== 'PAID' && status !== 'VOID';
}

function startOfDay(date: Date): Date {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d;
}

export function invoiceDueFlag(dueDate: string | null | undefined, status: string, asOf = new Date()): 'overdue' | 'due' | null {
  if (!dueDate || !isUnpaidInvoiceStatus(status)) return null;
  const due = startOfDay(new Date(dueDate));
  const today = startOfDay(asOf);
  if (due < today) return 'overdue';
  return null;
}
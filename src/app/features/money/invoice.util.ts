import type { Invoice } from '../../core/models';

/** Today as local "YYYY-MM-DD". */
export function localToday(): string {
  return new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

/** "Through today" starts here: any unbilled work, however old. */
export const ALL_UNBILLED_FROM = '2000-01-01';

/** Draft, Sent, Paid or Void in plain words. */
export function invoiceStatusLabel(i: Pick<Invoice, 'status'>): string {
  return { DRAFT: 'Not sent', SENT: 'Sent', PAID: 'Paid', VOID: 'Void' }[i.status] ?? i.status;
}

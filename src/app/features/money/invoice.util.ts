import type { CurrentUser, Invoice, InvoicePerson, InvoicePreviewLine, InvoiceStatus } from '../../core/models';
import { money, toNumber } from '../../core/models';
import { businessTodayKey, formatBusinessMoment, formatBusinessMomentDay, formatDateOnly, isDateOnlyBefore } from '../../core/dates';

/** Today on the business's calendar, "YYYY-MM-DD". */
export function localToday(): string {
  return businessTodayKey();
}

/** "Through today" starts here: any unbilled work, however old. */
export const ALL_UNBILLED_FROM = '2000-01-01';

/** Draft, Sent, Paid or Void in plain words. */
export function invoiceStatusLabel(i: Pick<Invoice, 'status'>): string {
  return { DRAFT: 'Not sent', SENT: 'Sent', PAID: 'Paid', VOID: 'Void' }[i.status] ?? i.status;
}

/** Sent, and its due day (a date-only value) is before today on the business's calendar. */
export function invoiceIsOverdue(i: Pick<Invoice, 'status' | 'dueDate'>): boolean {
  return i.status === 'SENT' && isDateOnlyBefore(i.dueDate, businessTodayKey());
}

/** List and detail chips: Not sent / Sent / Overdue / Paid / Void. */
export function invoiceStatusListLabel(i: Pick<Invoice, 'status' | 'dueDate'>): string {
  if (invoiceIsOverdue(i)) return 'Overdue';
  return invoiceStatusLabel(i);
}

/** Theme modifier for `.manila-chip.manila-chip--status` on invoice rows. */
export function invoiceStatusChipClass(status: InvoiceStatus, overdue = false): string {
  if (status === 'SENT' && overdue) return 'manila-chip--alert';
  return (
    {
      DRAFT: 'manila-chip--warn',
      SENT: 'manila-chip--muted',
      PAID: 'manila-chip--success',
      VOID: 'manila-chip--muted',
    }[status] ?? 'manila-chip--muted'
  );
}

type InvoiceListAccount = Pick<Invoice, 'client' | 'billToName'> & {
  lineItems?: { project?: { name: string; client?: { name: string } | null } | null }[] | null;
};

/** Account / property line on Money and lists (client, bill-to snapshot, or work project). */
export function invoiceListAccountName(i: InvoiceListAccount): string {
  if (i.client?.name) return i.client.name;
  if (i.billToName?.trim()) return i.billToName.trim();
  const project = i.lineItems?.[0]?.project;
  if (project?.client?.name) return project.client.name;
  if (project?.name) return project.name;
  return 'No account';
}

/** Visit type / task from the invoice line (e.g. "Cleaning"). */
export function invoiceWorkLineTitle(description: string): string {
  const head = description.split('\n')[0]?.trim() ?? '';
  const dash = head.indexOf(' — ');
  if (dash >= 0) {
    const task = head.slice(dash + 3).trim();
    if (task) return task;
  }
  return head || 'Time';
}

/** Work date for the invoice row header (matches API MM/DD/YY when possible). */
export function invoiceWorkLineDate(line: Pick<InvoicePreviewLine, 'description' | 'startedAt'>): string {
  if (line.startedAt) {
    if (!Number.isNaN(new Date(line.startedAt).getTime())) {
      return formatBusinessMomentDay(line.startedAt, { month: '2-digit', day: '2-digit', year: '2-digit' });
    }
  }
  const head = line.description.split('\n')[0]?.trim() ?? '';
  const dash = head.indexOf(' — ');
  if (dash >= 0) return head.slice(0, dash).trim();
  return head;
}

/** Title, quantity, and notes — full width under the date and amount. */
export function invoiceWorkLineDetail(line: InvoicePreviewLine, formatMoney: (n: number) => string): string {
  const title = invoiceWorkLineTitle(line.description);
  const note = invoiceWorkLineNote(line.description, title);

  const isExpense = !line.timeEntryIds.length && (line.expenseIds?.length ?? 0) > 0;
  const parts: string[] = [title];
  if (!isExpense) {
    const q = line.quantity;
    const fractional = Math.abs(q - Math.round(q)) > 0.001;
    const byHour = line.measure === 'hour' || (line.measure == null && (q > 1 || fractional));
    if (byHour) {
      parts.push(`${formatInvoiceHours(q)} at ${formatMoney(line.unitPrice)}/hr`);
    } else {
      const unit = invoiceWorkUnitName(title);
      const count = q === 1 ? '1' : Number.isInteger(q) ? String(q) : q.toFixed(2).replace(/\.?0+$/, '');
      parts.push(q === 1 ? `1 ${unit}` : `${count} ${unit}s`);
    }
  }
  if (note) parts.push(note);
  return parts.join(' · ');
}

/**
 * Timesheet note on the invoice line (API body). Often "Turnover clean: Property" or old test
 * seed copy "Test visit: Property" — keep the property name, drop redundant visit-type wording.
 */
function invoiceWorkLineNote(description: string, title: string): string {
  const raw = description
    .split('\n')
    .slice(1)
    .map((s) => s.trim())
    .filter(Boolean)
    .join(' ');
  if (!raw) return '';

  const testSeed = raw.replace(/^test visit:\s*/i, '').trim();
  if (testSeed !== raw) return testSeed;

  if (title) {
    const prefix = new RegExp(`^${escapeForRegExp(title)}\\s*:\\s*`, 'i');
    if (prefix.test(raw)) return raw.replace(prefix, '').trim();
  }

  return raw;
}

function escapeForRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function invoiceWorkUnitName(title: string): string {
  if (/clean/i.test(title)) return 'cleaning';
  return 'visit';
}

function formatInvoiceHours(q: number): string {
  const s = Number.isInteger(q) ? String(q) : q.toFixed(2).replace(/\.?0+$/, '');
  return `${s} ${q === 1 ? 'hr' : 'hrs'}`;
}

/* ----------------------------------------------------------------------------------------------------------------
 * Money in or money out, the way a bank statement shows it
 * ------------------------------------------------------------------------------------------------------------- */

/** in: money coming to whoever is looking. out: money they pay. */
export type InvoiceFlow = 'in' | 'out';

type InvoiceDirectionFields = Pick<Invoice, 'billTo' | 'createdById' | 'createdBy'>;

/**
 * Which way the money goes for the person looking. A client invoice is always money in. A bill to the business is
 * money in for the person who sent it (crew, a subcontractor) and money out for everyone else (the admins).
 */
export function invoiceFlow(i: InvoiceDirectionFields, user: CurrentUser | null): InvoiceFlow {
  if (i.billTo !== 'TENANT') return 'in';
  const creatorId = i.createdById ?? i.createdBy?.id ?? null;
  return !!user && creatorId === user.id ? 'in' : 'out';
}

export function personDisplayName(p: InvoicePerson | null | undefined): string {
  if (!p) return '';
  const full = [p.firstName, p.lastName].filter((x) => !!x?.trim()).join(' ').trim();
  return p.name?.trim() || full || p.email?.trim() || '';
}

/** The other side of the invoice for the person looking: who pays them, or who they pay. */
export type InvoiceParty = {
  name: string;
  /** Set when the other side is a person (a bill from crew): shown with their photo or initials. */
  person: InvoicePerson | null;
};

export function invoiceParty(i: InvoiceListAccount & InvoiceDirectionFields, user: CurrentUser | null): InvoiceParty {
  if (i.billTo === 'TENANT' && invoiceFlow(i, user) === 'out') {
    const person = i.createdBy ?? null;
    return { name: personDisplayName(person) || 'Someone on your team', person };
  }
  if (i.billTo === 'TENANT') return { name: i.billToName?.trim() || 'The business', person: null };
  return { name: invoiceListAccountName(i), person: null };
}

/** "+$200.00" or "−$200.00" (a true minus sign), like a bank statement. */
export function invoiceSignedAmount(total: string | number, flow: InvoiceFlow): string {
  return `${flow === 'in' ? '+' : '\u2212'}${money(Math.abs(toNumber(total)))}`;
}

/** Row and hero class for the amount: green in, coral out. */
export function invoiceFlowClass(flow: InvoiceFlow): string {
  return flow === 'in' ? 'manila-flow--in' : 'manila-flow--out';
}

/** The status in plain words for the list row: "You paid Dec 17", "Received Dec 17", "Due Dec 20", … */
export function invoiceStatusLine(i: Pick<Invoice, 'status' | 'dueDate' | 'paidAt'>, flow: InvoiceFlow): string {
  if (i.status === 'PAID') {
    const day = i.paidAt ? ` ${formatBusinessMomentDay(i.paidAt, { month: 'short', day: 'numeric' })}` : '';
    return flow === 'out' ? `You paid${day}` : `Received${day}`;
  }
  if (i.status === 'DRAFT') return 'Draft';
  if (i.status === 'VOID') return 'Void';
  if (!i.dueDate) return flow === 'out' ? 'Due now' : 'Sent';
  return invoiceIsOverdue(i) ? `Overdue since ${formatDateOnly(i.dueDate)}` : `Due ${formatDateOnly(i.dueDate)}`;
}

/** One sentence for the top of the invoice: "Nicole Smith billed you", "You billed Acme Co". */
export function invoiceHeadline(party: InvoiceParty, flow: InvoiceFlow): string {
  return flow === 'out' ? `${party.name} billed you` : `You billed ${party.name}`;
}

/** Sent-at and other real moments on the business's calendar. */
export function invoiceMoment(at: string): string {
  return formatBusinessMoment(at, { month: 'short', day: 'numeric', year: 'numeric' });
}

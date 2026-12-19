/**
 * Sample money data for checking the Money screens on a phone, without writing anything to the database (real
 * invoices post to the books). When switched on (More → Sample money data), fake invoices and unbilled items are
 * shown alongside the real ones. The switch is kept per device, so it stays on when you view as someone else.
 * Sample ids start with "sample-"; their screens are read-only.
 */
import type { CurrentUser, Invoice, InvoicePerson, InvoicePreview, InvoicePreviewLine, InvoiceStatus } from './models';
import type { InvoiceDetailResponse } from './money.service';
import { addDaysToDate, businessTodayKey, dateOnlyFromKey, instantForDateOnly, getBusinessTimeZone } from './dates';

const STORAGE_KEY = 'manila.sampleMoney';

export function sampleMoneyEnabled(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function setSampleMoney(on: boolean): void {
  try {
    if (on) localStorage.setItem(STORAGE_KEY, '1');
    else localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* storage unavailable: the switch just won't stick */
  }
}

export function isSampleId(id: string | null | undefined): boolean {
  return !!id && id.startsWith('sample-');
}

const NICOLE: InvoicePerson = { id: 'sample-person-nicole', firstName: 'Nicole', lastName: 'Sample', name: 'Nicole Sample', email: 'nicole@example.com', avatarUrl: null };
const LONNIE: InvoicePerson = { id: 'sample-person-lonnie', firstName: 'Lonnie', lastName: 'Sample', name: 'Lonnie Sample', email: 'lonnie@example.com', avatarUrl: null };

/** "MM/DD/YY" for a day n days before today (the business's calendar), like the API's line descriptions. */
function day(n: number): { key: string; short: string } {
  const key = addDaysToDate(businessTodayKey(), -n);
  return { key, short: `${key.slice(5, 7)}/${key.slice(8, 10)}/${key.slice(2, 4)}` };
}

function workLine(daysAgo: number, service: string, amount: number, measure: 'hour' | 'unit' = 'unit', qty = 1): InvoicePreviewLine {
  const d = day(daysAgo);
  return {
    projectId: 'sample-project-chalet',
    description: `${d.short} — ${service}\n${service}: Chez Nous Chalet`,
    quantity: qty,
    unitPrice: amount / qty,
    amount,
    timeEntryIds: [`sample-time-${daysAgo}`],
    startedAt: d.key,
    measure,
  };
}

function expenseLine(daysAgo: number, what: string, amount: number): InvoicePreviewLine {
  const d = day(daysAgo);
  return {
    projectId: null,
    description: `${d.short} — Supplies\n${what}`,
    quantity: 1,
    unitPrice: amount,
    amount,
    timeEntryIds: [],
    expenseIds: [`sample-expense-${daysAgo}`],
    startedAt: d.key,
    measure: 'unit',
  };
}

/** Work and expenses not invoiced yet, added to the real preview (display only; never sent to the builder). */
export function withSamplePreview(real: InvoicePreview): InvoicePreview {
  const work = [workLine(1, 'Cleaning', 200), workLine(4, 'Hot Tub Maintenance', 100), workLine(8, 'Cleaning', 200), workLine(10, 'Safety Inspection', 90, 'hour', 2)];
  const expenses = [expenseLine(3, 'Coffee pods (2 boxes)', 32.98), expenseLine(5, 'Dish soap and sponges', 18.42), expenseLine(6, 'Hot tub test strips', 14.99)];
  const sampleTotal = [...work, ...expenses].reduce((s, l) => s + l.amount, 0);
  return {
    ...real,
    projects: [{ projectId: 'sample-project-chalet', projectName: 'Chez Nous Chalet', lines: work, subtotal: 590 }, ...real.projects],
    expenses: [...expenses, ...real.expenses],
    subtotal: Math.round((real.subtotal + sampleTotal) * 100) / 100,
  };
}

type SampleSpec = {
  n: number;
  billTo: 'CLIENT' | 'TENANT';
  status: InvoiceStatus;
  issuedDaysAgo: number;
  dueInDays?: number | null;
  paidDaysAgo?: number;
  total: number;
  by: 'me' | InvoicePerson;
  party: string;
  lines: { description: string; quantity: number; unitPrice: number }[];
};

function specs(isAdmin: boolean): SampleSpec[] {
  const clean = (d: number) => ({ description: `${day(d).short} — Cleaning Chez Nous Chalet`, quantity: 1, unitPrice: 200 });
  const tub = (d: number) => ({ description: `${day(d).short} — Hot Tub Maintenance Chez Nous Chalet`, quantity: 1, unitPrice: 100 });
  const yours: SampleSpec[] = [
    { n: 901, billTo: 'TENANT', status: 'DRAFT', issuedDaysAgo: 0, total: 200, by: 'me', party: 'ByersHopp Etc', lines: [clean(0)] },
    { n: 902, billTo: 'TENANT', status: 'SENT', issuedDaysAgo: 3, dueInDays: 11, total: 432.98, by: 'me', party: 'ByersHopp Etc', lines: [clean(3), clean(5), { description: `${day(4).short} — Supplies\nCoffee pods (2 boxes)`, quantity: 1, unitPrice: 32.98 }] },
    { n: 903, billTo: 'TENANT', status: 'SENT', issuedDaysAgo: 40, dueInDays: -10, total: 200, by: 'me', party: 'ByersHopp Etc', lines: [clean(40)] },
    { n: 904, billTo: 'TENANT', status: 'PAID', issuedDaysAgo: 20, dueInDays: null, paidDaysAgo: 2, total: 400, by: 'me', party: 'ByersHopp Etc', lines: [clean(20), clean(22)] },
  ];
  if (!isAdmin) return yours;
  // A tenant admin sees bills from crew (money out) and invoices the business sent its clients (money in).
  return [
    { n: 911, billTo: 'TENANT', status: 'SENT', issuedDaysAgo: 2, dueInDays: 12, total: 418.42, by: NICOLE, party: 'ByersHopp Etc', lines: [clean(2), clean(6), { description: `${day(5).short} — Supplies\nDish soap and sponges`, quantity: 1, unitPrice: 18.42 }] },
    { n: 912, billTo: 'TENANT', status: 'SENT', issuedDaysAgo: 35, dueInDays: -5, total: 100, by: LONNIE, party: 'ByersHopp Etc', lines: [tub(35)] },
    { n: 913, billTo: 'TENANT', status: 'PAID', issuedDaysAgo: 9, dueInDays: null, paidDaysAgo: 1, total: 214.99, by: LONNIE, party: 'ByersHopp Etc', lines: [tub(9), tub(16), { description: `${day(10).short} — Supplies\nHot tub test strips`, quantity: 1, unitPrice: 14.99 }] },
    { n: 921, billTo: 'CLIENT', status: 'SENT', issuedDaysAgo: 5, dueInDays: 25, total: 1250, by: 'me', party: 'Oceanside Retreats', lines: [{ description: 'Property management, December', quantity: 1, unitPrice: 1250 }] },
    { n: 922, billTo: 'CLIENT', status: 'PAID', issuedDaysAgo: 30, dueInDays: 0, paidDaysAgo: 12, total: 875, by: 'me', party: 'Cannon Beach Cottages', lines: [{ description: 'Turnover coordination, November', quantity: 5, unitPrice: 175 }] },
    { n: 923, billTo: 'CLIENT', status: 'DRAFT', issuedDaysAgo: 0, total: 600, by: 'me', party: 'Oceanside Retreats', lines: [{ description: 'Deep clean, both units', quantity: 2, unitPrice: 300 }] },
  ];
}

function build(s: SampleSpec, user: CurrentUser | null): InvoiceDetailResponse {
  const me: InvoicePerson | null = user ? { id: user.id, firstName: user.firstName, lastName: user.lastName, name: user.name, email: user.email, avatarUrl: user.avatarUrl } : null;
  const by = s.by === 'me' ? me : s.by;
  const issue = day(s.issuedDaysAgo).key;
  // dueInDays counts from today: negative is overdue.
  const due = s.dueInDays == null ? null : addDaysToDate(businessTodayKey(), s.dueInDays);
  const paid = s.status === 'PAID' && s.paidDaysAgo != null ? instantForDateOnly(day(s.paidDaysAgo).key, getBusinessTimeZone()).toISOString() : null;
  const client = s.billTo === 'CLIENT' ? { id: `sample-client-${s.n}`, name: s.party, code: 'SAMPLE' } : null;
  return {
    id: `sample-${s.n}`,
    clientId: client?.id ?? null,
    displayNumber: `INV-${s.n}`,
    status: s.status,
    issueDate: dateOnlyFromKey(issue).toISOString(),
    dueDate: due ? dateOnlyFromKey(due).toISOString() : null,
    total: s.total,
    amountPaid: s.status === 'PAID' ? s.total : null,
    paidAt: paid,
    sentAt: s.status === 'DRAFT' ? null : instantForDateOnly(issue, getBusinessTimeZone()).toISOString(),
    billTo: s.billTo,
    billToName: s.party,
    createdById: by?.id ?? null,
    createdBy: by,
    attribution: { createdBy: by },
    client,
    lineItems: s.lines.map((l, i) => ({
      id: `sample-${s.n}-line-${i}`,
      description: l.description,
      quantity: l.quantity,
      unitPrice: l.unitPrice,
      amount: Math.round(l.quantity * l.unitPrice * 100) / 100,
      project: l.description.includes('Chez Nous Chalet') ? { id: 'sample-project-chalet', name: 'Chez Nous Chalet' } : null,
      expenseIds: l.description.includes('\n') ? [`sample-${s.n}-expense-${i}`] : [],
    })),
  } as InvoiceDetailResponse;
}

function isAdmin(user: CurrentUser | null): boolean {
  return !!user && (user.role === 'ADMIN' || user.isSuper);
}

/** Sample invoices for the person looking: their own bills to the business, plus (for admins) both directions. */
export function sampleInvoices(user: CurrentUser | null): InvoiceDetailResponse[] {
  return specs(isAdmin(user)).map((s) => build(s, user));
}

export function sampleInvoice(id: string, user: CurrentUser | null): InvoiceDetailResponse | null {
  return sampleInvoices(user).find((i) => i.id === id) ?? null;
}

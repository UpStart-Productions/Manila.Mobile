import { Injectable, inject } from '@angular/core';
import { Observable, map, of } from 'rxjs';
import { ApiService } from './api.service';
import { AuthService } from './auth.service';
import { isSampleId, sampleInvoice, sampleInvoices, sampleMoneyEnabled, withSamplePreview } from './sample-money';
import {
  Expense,
  ExpenseCategory,
  Invoice,
  InvoiceBillTo,
  InvoiceLinePayload,
  InvoicePerson,
  InvoicePreview,
} from './models';

export interface InvoiceDetailResponse extends Invoice {
  billTo?: InvoiceBillTo;
  billToName?: string | null;
  billToEmail?: string | null;
  notes?: string | null;
  subtotal?: string | number;
  taxAmount?: string | number | null;
  /** Who made and last changed it; avatar URLs here are ready to show (the raw createdBy's may not be). */
  attribution?: { createdBy?: InvoicePerson | null } | null;
  lineItems?: {
    id: string;
    description: string;
    quantity: string | number;
    unitPrice: string | number;
    amount: string | number;
    projectId?: string | null;
    project?: { id: string; name: string } | null;
    timeEntryIds?: string[];
    expenseIds?: string[];
  }[];
}

export interface ExpensePayload {
  description: string;
  amount: number;
  category?: string;
  incurredAt: string;
  projectId?: string;
  isReimbursable?: boolean;
  isBillable?: boolean;
  notes?: string;
}

/** Invoices and expenses, shown together on the Money tab. */
@Injectable({ providedIn: 'root' })
export class MoneyService {
  private readonly auth = inject(AuthService);

  constructor(private readonly api: ApiService) {}

  /** With sample money data on (More), sample invoices come first; real ones are unchanged. */
  invoices(): Observable<Invoice[]> {
    const real = this.api.get<Invoice[]>('/invoices');
    if (!sampleMoneyEnabled()) return real;
    return real.pipe(map((list) => [...sampleInvoices(this.auth.currentUser()), ...list]));
  }

  expenses(params: { userId?: string; from?: string; to?: string } = {}): Observable<Expense[]> {
    return this.api.get<Expense[]>('/expenses', params);
  }

  categories(): Observable<ExpenseCategory[]> {
    return this.api.get<ExpenseCategory[]>('/expense-categories');
  }

  createExpense(payload: ExpensePayload): Observable<Expense> {
    return this.api.post<Expense>('/expenses', payload);
  }

  expense(id: string): Observable<Expense> {
    return this.api.get<Expense>(`/expenses/${id}`);
  }

  updateExpense(id: string, payload: ExpensePayload): Observable<Expense> {
    return this.api.put<Expense>(`/expenses/${id}`, payload);
  }

  deleteExpense(id: string): Observable<{ deleted: boolean }> {
    return this.api.delete<{ deleted: boolean }>(`/expenses/${id}`);
  }

  uploadReceipt(id: string, file: Blob, fileName: string): Observable<Expense> {
    return this.api.postFile<Expense>(`/expenses/${id}/receipt`, file, fileName);
  }

  /** Unbilled time and expenses from one day to another (both "YYYY-MM-DD"). TENANT: always your own. */
  invoicePreview(billTo: InvoiceBillTo, from: string, to: string, clientId?: string): Observable<InvoicePreview> {
    return this.api.get<InvoicePreview>('/invoices/preview', { billTo, periodType: 'custom', from, to, clientId });
  }

  /**
   * The same preview for showing only (the Money tab's Ready to invoice), with sample items added when sample money
   * data is on. Never use this for the invoice builder: sample items must not reach a real invoice.
   */
  invoicePreviewForDisplay(billTo: InvoiceBillTo, from: string, to: string): Observable<InvoicePreview> {
    const real = this.invoicePreview(billTo, from, to);
    return sampleMoneyEnabled() && billTo === 'TENANT' ? real.pipe(map(withSamplePreview)) : real;
  }

  invoice(id: string): Observable<InvoiceDetailResponse> {
    if (isSampleId(id)) {
      const sample = sampleInvoice(id, this.auth.currentUser());
      if (sample) return of(sample);
    }
    return this.api.get<InvoiceDetailResponse>(`/invoices/${id}`);
  }

  createInvoice(payload: { billTo: InvoiceBillTo; clientId?: string; issueDate: string; lineItems: InvoiceLinePayload[] }): Observable<Invoice> {
    return this.api.post<Invoice>('/invoices', payload);
  }

  updateInvoice(
    id: string,
    payload: {
      issueDate?: string;
      dueDate?: string;
      notes?: string;
      lineItems?: InvoiceLinePayload[];
    },
  ): Observable<InvoiceDetailResponse> {
    return this.api.put<InvoiceDetailResponse>(`/invoices/${id}`, payload);
  }

  deleteInvoice(id: string): Observable<{ deleted: boolean }> {
    return this.api.delete<{ deleted: boolean }>(`/invoices/${id}`);
  }

  /** Finalize without emailing: it lands in Manila (an invoice to the business shows up for the admins there). */
  markInvoiceSent(id: string): Observable<Invoice> {
    return this.api.post<Invoice>(`/invoices/${id}/mark-sent`, {});
  }

  /** Email the invoice (PDF) to a client; a draft becomes Sent. */
  emailInvoice(id: string, to: string, toName?: string): Observable<{ sent: boolean; error?: string }> {
    return this.api.post<{ sent: boolean; error?: string }>(`/invoices/${id}/send`, { to, toName });
  }
}

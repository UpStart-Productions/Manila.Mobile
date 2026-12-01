import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiService } from './api.service';
import { Expense, ExpenseCategory, Invoice, InvoiceBillTo, InvoiceLinePayload, InvoicePreview } from './models';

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
  constructor(private readonly api: ApiService) {}

  invoices(): Observable<Invoice[]> {
    return this.api.get<Invoice[]>('/invoices');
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

  uploadReceipt(id: string, file: Blob, fileName: string): Observable<Expense> {
    return this.api.postFile<Expense>(`/expenses/${id}/receipt`, file, fileName);
  }

  /** Unbilled time and expenses from one day to another (both "YYYY-MM-DD"). TENANT: always your own. */
  invoicePreview(billTo: InvoiceBillTo, from: string, to: string, clientId?: string): Observable<InvoicePreview> {
    return this.api.get<InvoicePreview>('/invoices/preview', { billTo, periodType: 'custom', from, to, clientId });
  }

  createInvoice(payload: { billTo: InvoiceBillTo; clientId?: string; issueDate: string; lineItems: InvoiceLinePayload[] }): Observable<Invoice> {
    return this.api.post<Invoice>('/invoices', payload);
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

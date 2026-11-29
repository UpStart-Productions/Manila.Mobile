import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiService } from './api.service';
import { Expense, ExpenseCategory, Invoice } from './models';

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
}

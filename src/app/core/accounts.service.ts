import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiService } from './api.service';
import { Account } from './models';

/** Accounts are `clients` in the API. The list leaves out prospects by default. */
@Injectable({ providedIn: 'root' })
export class AccountsService {
  constructor(private readonly api: ApiService) {}

  list(): Observable<Account[]> {
    return this.api.get<Account[]>('/clients');
  }

  /** Active clients and rental properties the person can reach, by name: the picker for invoices (same as web). */
  lookup(): Observable<Pick<Account, 'id' | 'name'>[]> {
    return this.api.get<Pick<Account, 'id' | 'name'>[]>('/clients/lookup');
  }

  get(id: string): Observable<Account> {
    return this.api.get<Account>(`/clients/${id}`);
  }

  create(body: {
    name: string;
    email?: string;
    phone?: string;
    address?: string;
    city?: string;
    state?: string;
    zip?: string;
    website?: string;
    linkedInUrl?: string;
    notes?: string;
    journey?: Account['journey'];
  }): Observable<Account> {
    return this.api.post<Account>('/clients', {
      journey: body.journey ?? 'NONE',
      name: body.name,
      email: body.email,
      phone: body.phone,
      address: body.address,
      city: body.city,
      state: body.state,
      zip: body.zip,
      website: body.website,
      linkedInUrl: body.linkedInUrl,
      notes: body.notes,
    });
  }
}

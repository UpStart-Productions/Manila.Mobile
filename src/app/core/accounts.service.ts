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

  get(id: string): Observable<Account> {
    return this.api.get<Account>(`/clients/${id}`);
  }
}

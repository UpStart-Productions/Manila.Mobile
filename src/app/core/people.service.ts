import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiService } from './api.service';
import { Contact } from './models';

@Injectable({ providedIn: 'root' })
export class PeopleService {
  constructor(private readonly api: ApiService) {}

  list(): Observable<Contact[]> {
    return this.api.get<Contact[]>('/contacts');
  }

  get(id: string): Observable<Contact> {
    return this.api.get<Contact>(`/contacts/${id}`);
  }
}
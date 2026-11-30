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

  create(body: {
    firstName: string;
    lastName?: string;
    email?: string;
    phone?: string;
    title?: string;
    linkedInUrl?: string;
    personalUrl?: string;
    notes?: string;
  }): Observable<Contact> {
    return this.api.post<Contact>('/contacts', body);
  }

  update(
    id: string,
    body: Partial<Pick<Contact, 'firstName' | 'lastName' | 'title' | 'phone' | 'linkedInUrl' | 'personalUrl' | 'notes'>>,
  ): Observable<Contact> {
    return this.api.patch<Contact>(`/contacts/${id}`, body);
  }

  addEmail(id: string, email: string, isPrimary = true): Observable<Contact> {
    return this.api.post<Contact>(`/contacts/${id}/emails`, { email, isPrimary });
  }
}
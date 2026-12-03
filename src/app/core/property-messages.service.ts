import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiService } from './api.service';
import { PropertyMessage } from './models';

/** A rental property's shared message thread with the business, and photo uploads for it. */
@Injectable({ providedIn: 'root' })
export class PropertyMessagesService {
  private readonly api = inject(ApiService);

  /** visitId: only that visit's messages. */
  list(clientId: string, visitId?: string | null): Observable<PropertyMessage[]> {
    return this.api.get<PropertyMessage[]>(`/stays/properties/${clientId}/messages`, { visitId: visitId ?? undefined });
  }

  post(clientId: string, body: { body: string; visitId?: string | null; photos?: string[] }): Observable<PropertyMessage> {
    return this.api.post<PropertyMessage>(`/stays/properties/${clientId}/messages`, body);
  }

  /** The latest messages from other people at your properties (last 14 days, newest first). */
  recent(): Observable<(PropertyMessage & { clientName: string })[]> {
    return this.api.get<(PropertyMessage & { clientName: string })[]>('/stays/messages/recent');
  }

  /** Upload a photo (from the camera) for a message, as a file (no base64: smaller, under proxy limits); returns its URL. */
  uploadPhoto(clientId: string, blob: Blob, fileName: string): Observable<{ url: string }> {
    return this.api.postFile<{ url: string }>(`/stays/properties/${clientId}/uploads`, blob, fileName);
  }
}

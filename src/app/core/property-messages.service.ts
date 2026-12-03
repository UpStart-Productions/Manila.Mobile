import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiService } from './api.service';
import { PropertyMessage, PropertyTopic, PropertyTopicDetail } from './models';

/**
 * A rental property's messages: topics (titled threads). You only see the topics you started or were tagged in.
 * Starting one means tagging someone with @; @ in a reply brings someone else in.
 */
@Injectable({ providedIn: 'root' })
export class PropertyMessagesService {
  private readonly api = inject(ApiService);

  /** Your topics at a property, latest first. visitId: only those about that visit. */
  topics(clientId: string, visitId?: string | null): Observable<PropertyTopic[]> {
    return this.api.get<PropertyTopic[]>(`/stays/properties/${clientId}/topics`, { visitId: visitId ?? undefined });
  }

  /** Opening a topic marks it read. */
  topic(clientId: string, id: string): Observable<PropertyTopicDetail> {
    return this.api.get<PropertyTopicDetail>(`/stays/properties/${clientId}/topics/${id}`);
  }

  create(clientId: string, body: { title: string; body: string; photos?: string[]; visitId?: string | null; urgent?: boolean }): Observable<PropertyTopicDetail> {
    return this.api.post<PropertyTopicDetail>(`/stays/properties/${clientId}/topics`, body);
  }

  update(clientId: string, id: string, body: { title?: string; urgent?: boolean; resolved?: boolean }): Observable<PropertyTopicDetail> {
    return this.api.patch<PropertyTopicDetail>(`/stays/properties/${clientId}/topics/${id}`, body);
  }

  reply(clientId: string, id: string, body: { body: string; photos?: string[] }): Observable<PropertyMessage> {
    return this.api.post<PropertyMessage>(`/stays/properties/${clientId}/topics/${id}/messages`, body);
  }

  /** Your topics at every property. attention: only urgent-open or unread ones (the home screen). */
  mine(attention = false): Observable<PropertyTopic[]> {
    return this.api.get<PropertyTopic[]>('/stays/topics/mine', { attention: attention ? '1' : undefined });
  }

  /** Upload a photo (from the camera) for a message, as a file (no base64: smaller, under proxy limits); returns its URL. */
  uploadPhoto(clientId: string, blob: Blob, fileName: string): Observable<{ url: string }> {
    return this.api.postFile<{ url: string }>(`/stays/properties/${clientId}/uploads`, blob, fileName);
  }
}

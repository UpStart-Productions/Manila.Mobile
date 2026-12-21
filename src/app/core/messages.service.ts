import { Injectable, inject, signal } from '@angular/core';
import { Observable, firstValueFrom } from 'rxjs';
import { ApiService } from './api.service';
import { Conversation, ConversationDetail, ConversationMessage, PropertyPerson } from './models';

/**
 * Messages, the chat icon beside the bell (same API as the web app's Messages): direct messages, service threads and
 * older property topics. Its own badge (conversations with messages you haven't read), apart from the bell.
 */
@Injectable({ providedIn: 'root' })
export class MessagesService {
  private readonly api = inject(ApiService);

  /** Conversations with messages you haven't read: the chat icon's badge. */
  readonly unread = signal(0);

  async refreshUnread(): Promise<void> {
    try {
      const { conversations } = await firstValueFrom(this.api.get<{ conversations: number }>('/messages/unread'));
      this.unread.set(conversations);
    } catch {
      /* keep the last count */
    }
  }

  /** Your conversations, latest first. Admins can ask for every conversation (all). */
  list(all = false): Observable<Conversation[]> {
    return this.api.get<Conversation[]>('/messages', { all: all ? '1' : undefined });
  }

  /** Who you can message: everyone with a login here except you. */
  people(): Observable<PropertyPerson[]> {
    return this.api.get<PropertyPerson[]>('/messages/people');
  }

  /** Message people directly. Messaging the same people again continues that conversation. */
  startDirect(body: { userIds: string[]; body: string; photos?: string[] }): Observable<ConversationDetail> {
    return this.api.post<ConversationDetail>('/messages/direct', body);
  }

  /** Opening a conversation marks it read. */
  conversation(id: string): Observable<ConversationDetail> {
    return this.api.get<ConversationDetail>(`/messages/${id}`);
  }

  update(id: string, body: { urgent?: boolean; resolved?: boolean }): Observable<ConversationDetail> {
    return this.api.patch<ConversationDetail>(`/messages/${id}`, body);
  }

  reply(id: string, body: { body: string; photos?: string[] }): Observable<ConversationMessage> {
    return this.api.post<ConversationMessage>(`/messages/${id}/messages`, body);
  }

  /** Your own message, within an hour of sending it. */
  editMessage(id: string, messageId: string, body: string): Observable<ConversationMessage> {
    return this.api.patch<ConversationMessage>(`/messages/${id}/messages/${messageId}`, { body });
  }

  /** Deleting a conversation's only message deletes the conversation (topicDeleted). */
  deleteMessage(id: string, messageId: string): Observable<{ ok: true; topicDeleted: boolean }> {
    return this.api.delete<{ ok: true; topicDeleted: boolean }>(`/messages/${id}/messages/${messageId}`);
  }

  /** Who can be in a conversation; inConversation: already in it (people are added, never taken out). */
  conversationPeople(id: string): Observable<(PropertyPerson & { inConversation: boolean })[]> {
    return this.api.get<(PropertyPerson & { inConversation: boolean })[]>(`/messages/${id}/people`);
  }

  /** Add people: they see the whole conversation and hear they were added. */
  addPeople(id: string, userIds: string[]): Observable<ConversationDetail> {
    return this.api.post<ConversationDetail>(`/messages/${id}/people`, { userIds });
  }

  /** A service's thread: null until someone writes on it. Opening it marks it read. */
  serviceThread(visitId: string): Observable<{ thread: ConversationDetail | null }> {
    return this.api.get<{ thread: ConversationDetail | null }>(`/messages/services/${visitId}`);
  }

  /** Write on a service: the first message starts its thread (the person doing it hears about every one). */
  postToService(visitId: string, body: { body: string; photos?: string[] }): Observable<ConversationDetail> {
    return this.api.post<ConversationDetail>(`/messages/services/${visitId}`, body);
  }

  /** A photo for a direct message, as a file; returns its URL. (Property conversations use the property's upload.) */
  uploadPhoto(blob: Blob, fileName: string): Observable<{ url: string }> {
    return this.api.postFile<{ url: string }>('/messages/uploads', blob, fileName);
  }
}

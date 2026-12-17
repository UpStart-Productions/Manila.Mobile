import { Injectable, inject } from '@angular/core';
import { firstValueFrom, Observable } from 'rxjs';
import { ApiService } from './api.service';
import { FormAnswerNote, FormFileRef, Visit, VisitDetail } from './models';
import { StaysService, propertyOccupiedToday, todayDateKey } from './stays.service';

/** Visits (Schedule) and their checklists. Crew see their own visits plus open ones at their properties. */
@Injectable({ providedIn: 'root' })
export class VisitsService {
  private readonly api = inject(ApiService);
  private readonly stays = inject(StaysService);

  list(from: Date, to: Date, clientId?: string): Observable<Visit[]> {
    return this.api.get<Visit[]>('/visits', {
      from: from.toISOString(),
      to: to.toISOString(),
      ...(clientId ? { clientId } : {}),
    });
  }

  get(id: string): Observable<VisitDetail> {
    return this.api.get<VisitDetail>(`/visits/${id}`);
  }

  /** Visit detail with property.occupied set from GET /stays (matches Properties on the web). */
  async getWithOccupancy(id: string): Promise<VisitDetail> {
    const detail = await firstValueFrom(this.get(id));
    return this.enrichOccupied(detail);
  }

  async enrichOccupied(detail: VisitDetail): Promise<VisitDetail> {
    if (!detail.property) return detail;
    const today = todayDateKey(detail.timezone);
    try {
      const rows = await firstValueFrom(this.stays.listForDay(detail.clientId, today));
      return { ...detail, property: { ...detail.property, occupied: propertyOccupiedToday(rows, today) } };
    } catch {
      return detail;
    }
  }

  /** Take an open visit: it becomes yours. */
  claim(id: string): Observable<VisitDetail> {
    return this.api.post<VisitDetail>(`/visits/${id}/claim`);
  }

  async claimWithOccupancy(id: string): Promise<VisitDetail> {
    return this.enrichOccupied(await firstValueFrom(this.claim(id)));
  }

  /** Mark done. No clock: flat-fee visits take their planned hours; hourly ones the hours given. */
  markDone(id: string, hours?: number): Observable<VisitDetail> {
    return this.api.post<VisitDetail>(`/visits/${id}/finish`, hours != null ? { hours } : {});
  }

  /** The visit's copy of a checklist (made the first time). */
  openForm(formId: string, clientId: string, visitId: string): Observable<{ id: string }> {
    return this.api.post<{ id: string }>('/client-forms/records', { formId, clientId, visitId });
  }

  /** Save some answers and failed-answer notes (fields left out keep theirs; a null note clears it). */
  saveAnswers(recordId: string, values: Record<string, unknown>, notes?: Record<string, FormAnswerNote | null>): Observable<unknown> {
    return this.api.put(`/client-forms/records/${recordId}`, { values, ...(notes && Object.keys(notes).length ? { notes } : {}) });
  }

  /** Finished: the server checks required questions. */
  submitForm(recordId: string): Observable<unknown> {
    return this.api.post(`/client-forms/records/${recordId}/submit`);
  }

  /** Back to In progress so the answers can change. */
  reopenForm(recordId: string): Observable<unknown> {
    return this.api.post(`/client-forms/records/${recordId}/reopen`);
  }

  uploadFormFile(formId: string, file: Blob, fileName: string): Observable<FormFileRef> {
    return this.api.postFile<FormFileRef>(`/form-files/forms/${formId}`, file, fileName);
  }

  /** A photo for a Photo question or a failing answer: the server keeps the original as taken. */
  uploadFormPhoto(formId: string, file: Blob, fileName: string): Observable<FormFileRef> {
    return this.api.postFile<FormFileRef>(`/form-files/forms/${formId}/photos`, file, fileName);
  }
}

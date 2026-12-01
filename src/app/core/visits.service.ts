import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiService } from './api.service';
import { FormFileRef, Visit, VisitDetail } from './models';

/** Visits (Schedule) and their checklists. Crew see their own visits plus open ones at their properties. */
@Injectable({ providedIn: 'root' })
export class VisitsService {
  private readonly api = inject(ApiService);

  list(from: Date, to: Date): Observable<Visit[]> {
    return this.api.get<Visit[]>('/visits', { from: from.toISOString(), to: to.toISOString() });
  }

  get(id: string): Observable<VisitDetail> {
    return this.api.get<VisitDetail>(`/visits/${id}`);
  }

  /** Take an open visit: it becomes yours. */
  claim(id: string): Observable<VisitDetail> {
    return this.api.post<VisitDetail>(`/visits/${id}/claim`);
  }

  /** Mark done. No clock: flat-fee visits take their planned hours; hourly ones the hours given. */
  markDone(id: string, hours?: number): Observable<VisitDetail> {
    return this.api.post<VisitDetail>(`/visits/${id}/finish`, hours != null ? { hours } : {});
  }

  /** The visit's copy of a checklist (made the first time). */
  openForm(formId: string, clientId: string, visitId: string): Observable<{ id: string }> {
    return this.api.post<{ id: string }>('/client-forms/records', { formId, clientId, visitId });
  }

  /** Save some answers (fields left out keep theirs). */
  saveAnswers(recordId: string, values: Record<string, unknown>): Observable<unknown> {
    return this.api.put(`/client-forms/records/${recordId}`, { values });
  }

  /** Finished: the server checks required questions. */
  submitForm(recordId: string): Observable<unknown> {
    return this.api.post(`/client-forms/records/${recordId}/submit`);
  }

  uploadFormFile(formId: string, file: Blob, fileName: string): Observable<FormFileRef> {
    return this.api.postFile<FormFileRef>(`/form-files/forms/${formId}`, file, fileName);
  }
}

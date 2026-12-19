import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiService } from './api.service';
import { PipelineBoard, PipelineCard } from './models';

@Injectable({ providedIn: 'root' })
export class PipelineService {
  constructor(private readonly api: ApiService) {}

  get(id: string): Observable<PipelineCard> {
    return this.api.get<PipelineCard>(`/leads/${id}`);
  }

  list(): Observable<PipelineBoard[]> {
    return this.api.get<PipelineBoard[]>('/pipelines');
  }
}

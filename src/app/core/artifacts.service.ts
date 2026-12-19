import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiService } from './api.service';
import { ProjectArtifact } from './models';

@Injectable({ providedIn: 'root' })
export class ArtifactsService {
  constructor(private readonly api: ApiService) {}

  forProject(projectId: string): Observable<ProjectArtifact[]> {
    return this.api.get<ProjectArtifact[]>('/artifacts', { projectId });
  }
}
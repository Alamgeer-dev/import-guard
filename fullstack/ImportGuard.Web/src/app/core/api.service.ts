import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { AdminOverview, AnalysisResult, API_BASE, JobInfo, MapResult, TypeResult } from './config';

export interface EncodingOptions {
  fixMojibake: boolean;
  removeBom: boolean;
  trimCells: boolean;
  normalizeLines: boolean;
  removeEmptyRows: boolean;
}

@Injectable({ providedIn: 'root' })
export class ApiService {
  private readonly http = inject(HttpClient);

  validate(text: string, platform: string): Observable<AnalysisResult> {
    return this.http.post<AnalysisResult>(`${API_BASE}/api/tools/validate`, { text, platform });
  }

  map(text: string, template: string, mapping?: Record<string, string>): Observable<MapResult> {
    return this.http.post<MapResult>(`${API_BASE}/api/tools/map`, { text, template, mapping });
  }

  templates(): Observable<Record<string, string[]>> {
    return this.http.get<Record<string, string[]>>(`${API_BASE}/api/tools/templates`);
  }

  types(text: string): Observable<TypeResult> {
    return this.http.post<TypeResult>(`${API_BASE}/api/tools/types`, { text });
  }

  encoding(text: string, options: EncodingOptions): Observable<{ text: string }> {
    return this.http.post<{ text: string }>(`${API_BASE}/api/tools/encoding`, { text, ...options });
  }

  jobs(): Observable<JobInfo[]> {
    return this.http.get<JobInfo[]>(`${API_BASE}/api/jobs`);
  }

  job(id: number): Observable<JobInfo> {
    return this.http.get<JobInfo>(`${API_BASE}/api/jobs/${id}`);
  }

  createJob(files: File[], platform: string): Observable<{ id: number; status: string; files: number }> {
    const form = new FormData();
    files.forEach(file => form.append('files', file, file.name));
    form.append('platform', platform);
    return this.http.post<{ id: number; status: string; files: number }>(`${API_BASE}/api/jobs`, form);
  }

  downloadUrl(jobId: number, fileId: number, kind: 'corrected' | 'report'): string {
    return `${API_BASE}/api/jobs/${jobId}/download/${fileId}?kind=${kind}`;
  }

  download(jobId: number, fileId: number, kind: 'corrected' | 'report'): Observable<Blob> {
    return this.http.get(this.downloadUrl(jobId, fileId, kind), { responseType: 'blob' });
  }

  adminOverview(): Observable<AdminOverview> {
    return this.http.get<AdminOverview>(`${API_BASE}/api/admin/overview`);
  }
}

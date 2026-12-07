import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import {
  AdminAnalytics,
  AdminAuditEntry,
  AdminJob,
  AdminOverview,
  AdminSettings,
  AdminSettingsValues,
  AdminUser,
  AnalysisResult,
  API_BASE,
  JobInfo,
  MapResult,
  SiteConfig,
  TypeResult,
} from './config';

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

  siteConfig(): Observable<SiteConfig> {
    return this.http.get<SiteConfig>(`${API_BASE}/api/site/config`);
  }

  trackPageView(path: string, referrer: string): Observable<void> {
    return this.http.post<void>(`${API_BASE}/api/analytics/pageview`, { path, referrer });
  }

  adminOverview(): Observable<AdminOverview> {
    return this.http.get<AdminOverview>(`${API_BASE}/api/admin/overview`);
  }

  adminAnalytics(days: number): Observable<AdminAnalytics> {
    return this.http.get<AdminAnalytics>(`${API_BASE}/api/admin/analytics?days=${days}`);
  }

  adminUsers(search = ''): Observable<AdminUser[]> {
    return this.http.get<AdminUser[]>(
      `${API_BASE}/api/admin/users?search=${encodeURIComponent(search)}`,
    );
  }

  adminUpdateUser(id: number, patch: { plan?: string; disabled?: boolean }): Observable<{ ok: boolean }> {
    return this.http.patch<{ ok: boolean }>(`${API_BASE}/api/admin/users/${id}`, patch);
  }

  adminDeleteUser(id: number): Observable<{ ok: boolean }> {
    return this.http.delete<{ ok: boolean }>(`${API_BASE}/api/admin/users/${id}`);
  }

  adminJobs(status = ''): Observable<AdminJob[]> {
    return this.http.get<AdminJob[]>(
      `${API_BASE}/api/admin/jobs?status=${encodeURIComponent(status)}`,
    );
  }

  adminRetryJob(id: number): Observable<{ ok: boolean }> {
    return this.http.post<{ ok: boolean }>(`${API_BASE}/api/admin/jobs/${id}/retry`, {});
  }

  adminDeleteJob(id: number): Observable<{ ok: boolean }> {
    return this.http.delete<{ ok: boolean }>(`${API_BASE}/api/admin/jobs/${id}`);
  }

  adminCleanup(): Observable<{ ok: boolean; files: number }> {
    return this.http.post<{ ok: boolean; files: number }>(`${API_BASE}/api/admin/cleanup`, {});
  }

  adminSettings(): Observable<AdminSettings> {
    return this.http.get<AdminSettings>(`${API_BASE}/api/admin/settings`);
  }

  adminSaveSettings(patch: Partial<AdminSettingsValues>): Observable<AdminSettings> {
    return this.http.put<AdminSettings>(`${API_BASE}/api/admin/settings`, patch);
  }

  adminAudit(): Observable<AdminAuditEntry[]> {
    return this.http.get<AdminAuditEntry[]>(`${API_BASE}/api/admin/audit?limit=100`);
  }
}

import { DatePipe } from '@angular/common';
import { Component, OnDestroy, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { ApiService } from '../core/api.service';
import { AuthService } from '../core/auth.service';
import { JobInfo } from '../core/config';
import { PLATFORMS } from '../core/platforms';
import { downloadBlob, displaySize } from '../core/file-utils';
import { ToastService } from '../core/toast.service';

@Component({
  selector: 'app-dashboard',
  imports: [RouterLink, DatePipe],
  template: `
    <section class="container pagehead">
      <div class="crumbs"><a routerLink="/">Home</a> / Dashboard</div>
      <div class="eyebrow">Bulk import jobs</div>
      <h1>Your validation queue.</h1>
      <p>Upload up to {{ user()?.plan === 'Pro' ? 50 : 5 }} files per job. The API validates each file in the background and writes a corrected CSV plus a diagnostics report.</p>
    </section>

    <section class="container">
      <div class="workbench">
        <div class="wb-head">
          <h2>New job</h2>
          <span class="wb-badge">{{ user()?.email }} · {{ user()?.plan }} plan</span>
        </div>
        <div class="wb-body">
          <div class="grid two" style="gap:16px;align-items:start">
            <div class="field">
              <label for="platform">Destination</label>
              <select id="platform" [value]="platform()" (change)="platform.set($any($event.target).value)">
                @for (p of platforms; track p.key) { <option [value]="p.key">{{ p.name }}</option> }
              </select>
            </div>
            <div class="field">
              <label for="files">Files (CSV / TSV)</label>
              <input id="files" type="file" multiple accept=".csv,.tsv,.txt" (change)="onFiles($event)" />
              <small class="hint" style="margin-top:6px">{{ selectedLabel() }}</small>
            </div>
          </div>
          <div class="controls">
            <button class="btn primary" type="button" [disabled]="!selected().length || busy()" (click)="create()">
              {{ busy() ? 'Uploading…' : 'Queue job →' }}
            </button>
            <button class="btn" type="button" [disabled]="jobs().length === 0" (click)="refresh()">Refresh</button>
          </div>
          @if (error()) {
            <div class="result-note" style="border-color:#ff708055;background:#ff70800d">
              <b style="color:var(--red)">Something went wrong.</b> {{ error() }}
            </div>
          }
        </div>
      </div>
    </section>

    <section class="section" style="border-top:0;padding-top:26px">
      <div class="container">
        @if (jobs().length === 0) {
          <div class="empty-state">No jobs yet. Upload a few files above and the job will appear here.</div>
        }
        @for (job of jobs(); track job.id) {
          <div class="job-card">
            <div class="job-head">
              <div>
                <strong>Job #{{ job.id }}</strong>
                <span class="tag">{{ job.platform }}</span>
                <span class="badge" [class.ok]="job.status === 'Completed'" [class.warn]="job.status === 'Running' || job.status === 'Queued'" [class.error]="job.status === 'Failed'">{{ job.status }}</span>
              </div>
              <span class="muted">{{ job.createdAt | date:'medium' }}</span>
            </div>
            <div class="tablewrap" style="max-height:none">
              <table>
                <thead><tr><th>File</th><th>Status</th><th>Rows</th><th>Errors</th><th>Warnings</th><th>Ready</th><th>Download</th></tr></thead>
                <tbody>
                  @for (file of job.files; track file.id) {
                    <tr>
                      <td>{{ file.originalName }}</td>
                      <td><span class="badge" [class.ok]="file.status === 'Completed'" [class.warn]="file.status === 'Queued' || file.status === 'Running'" [class.error]="file.status === 'Failed'">{{ file.status }}</span></td>
                      <td class="mono">{{ file.rows }}</td>
                      <td class="mono">{{ file.errors }}</td>
                      <td class="mono">{{ file.warnings }}</td>
                      <td class="mono">{{ file.readiness }}%</td>
                      <td>
                        @if (file.status === 'Completed') {
                          <button class="btn sm" type="button" (click)="download(job, file, 'corrected')">CSV</button>
                          <button class="btn sm ghost" type="button" (click)="download(job, file, 'report')">Report</button>
                        } @else if (file.errorMessage) {
                          <span class="muted">{{ file.errorMessage }}</span>
                        } @else {
                          <span class="muted">—</span>
                        }
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
            @if (job.errorMessage) { <p class="error-line">{{ job.errorMessage }}</p> }
          </div>
        }
      </div>
    </section>
  `,
  styles: [`
    .pagehead { padding:52px 0 24px; }
    .pagehead h1 { font-size:clamp(32px,4.4vw,48px); line-height:1.08; letter-spacing:-1.8px; margin:13px 0 12px; }
    .job-card { border:1px solid var(--line); border-radius:18px; background:linear-gradient(155deg,#101a2c,#0b1424); padding:18px; margin-bottom:16px; }
    .job-head { display:flex; justify-content:space-between; gap:12px; align-items:center; flex-wrap:wrap; margin-bottom:14px; }
    .job-head > div { display:flex; gap:9px; align-items:center; flex-wrap:wrap; }
    .muted { color:var(--dim); font-size:12.5px; }
    .error-line { color:var(--red); font-size:13px; margin:10px 0 0; }
    .field input[type=file] { background:#091221; border:1px solid var(--line); border-radius:11px; padding:10px 12px; color:var(--muted); width:100%; }
  `]
})
export class DashboardPage implements OnDestroy {
  readonly jobs = signal<JobInfo[]>([]);
  readonly selected = signal<File[]>([]);
  readonly platform = signal('shopify');
  readonly busy = signal(false);
  readonly error = signal('');
  readonly platforms = PLATFORMS;

  private readonly api = inject(ApiService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private poller?: ReturnType<typeof setInterval>;

  readonly user = this.auth.user;

  constructor() {
    this.refresh();
    this.poller = setInterval(() => {
      if (this.jobs().some(job => job.status === 'Queued' || job.status === 'Running')) this.refresh();
    }, 4000);
  }

  ngOnDestroy(): void {
    if (this.poller) clearInterval(this.poller);
  }

  selectedLabel(): string {
    const files = this.selected();
    if (!files.length) return 'No files selected.';
    const bytes = files.reduce((sum, file) => sum + file.size, 0);
    return `${files.length} file${files.length === 1 ? '' : 's'} · ${displaySize(bytes)}`;
  }

  onFiles(event: Event): void {
    const input = event.target as HTMLInputElement;
    this.selected.set(Array.from(input.files ?? []));
  }

  create(): void {
    if (!this.selected().length) return;
    this.busy.set(true);
    this.error.set('');
    this.api.createJob(this.selected(), this.platform()).subscribe({
      next: result => {
        this.busy.set(false);
        this.selected.set([]);
        this.toast.show(`Job #${result.id} queued with ${result.files} file(s).`);
        this.refresh();
      },
      error: err => {
        this.busy.set(false);
        this.error.set(this.apiError(err));
      }
    });
  }

  refresh(): void {
    this.api.jobs().subscribe({
      next: jobs => this.jobs.set(jobs),
      error: err => {
        if ((err as { status?: number }).status === 401) {
          this.auth.logout();
          this.router.navigateByUrl('/login');
          return;
        }
        this.error.set(this.apiError(err));
      }
    });
  }

  download(job: JobInfo, file: { id: number; originalName: string }, kind: 'corrected' | 'report'): void {
    this.api.download(job.id, file.id, kind).subscribe({
      next: blob => {
        const base = file.originalName.replace(/\.(csv|tsv|txt)$/i, '');
        downloadBlob(`${base}_${kind}.csv`, blob);
        this.toast.show('Download started.');
      },
      error: err => this.error.set(this.apiError(err))
    });
  }

  private apiError(err: unknown): string {
    const anyErr = err as { status?: number; error?: { message?: string }; message?: string };
    if (anyErr?.status === 0) return 'The API is not running. Start the Hono API (npm start in backend) at http://localhost:5080.';
    return anyErr?.error?.message || anyErr?.message || 'Unexpected error.';
  }
}

import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ActivatedRoute, Router } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../core/api.service';
import { AnalysisIssue, AnalysisResult } from '../core/config';
import { SAMPLES } from '../core/sample-data';
import { GENERIC_PLATFORM, PLATFORMS, PlatformMeta, platformByKey } from '../core/platforms';
import { downloadText, readFileText } from '../core/file-utils';
import { preventDefaultUnlessReplay } from '../core/event-utils';
import { ToastService } from '../core/toast.service';

@Component({
  selector: 'app-validator',
  imports: [RouterLink, FormsModule],
  template: `
    <section class="container pagehead">
      <div class="crumbs"><a routerLink="/">Home</a> / <a routerLink="/tools">Tools</a> / {{ platform().name }} validator</div>
      <div class="eyebrow">Import readiness report</div>
      <h1>{{ platform().heading }}</h1>
      <p>{{ platform().intro }}</p>
    </section>

    <section class="container" style="padding-bottom:10px">
      <div class="workbench">
        <div class="wb-head">
          <h2>Validate a file</h2>
          <span class="wb-badge">Runs on the ImportGuard API</span>
        </div>
        <div class="wb-body">
          <div class="field" style="max-width:420px">
            <label for="platform">Importing into</label>
            <select id="platform" [ngModel]="platform().key" (ngModelChange)="changePlatform($event)">
              @for (p of allPlatforms; track p.key) {
                <option [value]="p.key">{{ p.name }}</option>
              }
            </select>
          </div>

          <div class="drop" role="button" tabindex="0" [class.drag]="dragging()" (click)="fileInput.click()"
               (keydown.enter)="fileInput.click()" (keydown.space)="onSpace($event, fileInput)"
               (dragover)="onDrag($event, true)" (dragleave)="onDrag($event, false)" (drop)="onDrop($event)">
            <div>
              <div class="drop-icon">⇪</div>
              <strong>{{ fileName() || 'Drop your CSV here or click to browse' }}</strong>
              <span>{{ !fileName() ? 'CSV or TSV · processed by the API · max 1 MB for anonymous validation' : busy() ? 'Analyzing…' : result() ? fileSize() + ' · analyzed' : fileSize() + ' · ready to analyze' }}</span>
            </div>
          </div>
          <input #fileInput type="file" accept=".csv,.tsv,.txt" class="hidden" (change)="onFile($event)" />

          <div class="controls">
            <button class="btn primary" type="button" [disabled]="!text() || busy()" (click)="run()">
              {{ busy() ? 'Analyzing…' : 'Analyze file →' }}
            </button>
            <button class="btn" type="button" (click)="useSample()">Use sample data</button>
            <button class="btn ghost" type="button" (click)="reset()">Reset</button>
          </div>
          <p class="hint">Tip: try the sample first — it deliberately contains errors so you can see how the report works.</p>

          @if (error()) {
            <div class="result-note error">
              <b style="color:var(--red)">Could not analyze this file.</b> {{ error() }}
            </div>
          }

          @if (result(); as r) {
            <div class="results">
              <div class="summary">
                <div class="stat"><span>Rows</span><b>{{ r.rows }}</b></div>
                <div class="stat err"><span>Errors</span><b>{{ r.errors }}</b></div>
                <div class="stat bad"><span>Warnings</span><b>{{ r.warnings }}</b></div>
                <div class="stat good"><span>Ready to import</span><b>{{ r.readiness }}%</b></div>
              </div>

              <div class="result-note">
                <b>{{ r.profile }}</b> · {{ r.issues.length }} diagnostic{{ r.issues.length === 1 ? '' : 's' }} shown ·
                {{ r.fixedCells }} cell{{ r.fixedCells === 1 ? '' : 's' }} auto-fixed.
                @if (r.errors === 0) {
                  No blocking errors were found — download the corrected file or import the original.
                } @else {
                  Fix the {{ r.errors }} error{{ r.errors === 1 ? '' : 's' }} below, then download the corrected CSV.
                }
              </div>

              @if (r.issues.length > 0) {
                <div class="tabs">
                  <button class="tab" [class.active]="filter() === 'all'" type="button" (click)="filter.set('all')">All ({{ r.issues.length }})</button>
                  <button class="tab" [class.active]="filter() === 'error'" type="button" (click)="filter.set('error')">Errors ({{ r.errors }})</button>
                  <button class="tab" [class.active]="filter() === 'warning'" type="button" (click)="filter.set('warning')">Warnings ({{ r.warnings }})</button>
                </div>
                <div class="tablewrap">
                  <table>
                    <thead><tr><th>Severity</th><th>Check</th><th>Row</th><th>Column</th><th>What happened</th><th>Value</th></tr></thead>
                    <tbody>
                      @for (issue of filteredIssues(); track $index) {
                        <tr>
                          <td><span class="badge" [class.error]="issue.severity === 'error'" [class.warn]="issue.severity === 'warning'">{{ issue.severity }}</span></td>
                          <td>{{ issue.type }}</td>
                          <td class="mono">{{ issue.row }}</td>
                          <td>{{ issue.column }}</td>
                          <td>{{ issue.message }}</td>
                          <td class="mono">{{ issue.value || '—' }}</td>
                        </tr>
                      }
                    </tbody>
                  </table>
                </div>
              } @else {
                <div class="empty-state" style="margin-top:14px">No issues found. This file looks ready for {{ platform().name }}.</div>
              }

              <div class="controls">
                <button class="btn primary" type="button" (click)="downloadCorrected()">Download corrected CSV</button>
                <button class="btn" type="button" (click)="downloadReport()">Download diagnostics report</button>
              </div>
            </div>
          }
        </div>
      </div>
    </section>

    <section class="section">
      <div class="container">
        <div class="section-head">
          <div><div class="eyebrow">What this validator checks</div><h2>{{ platform().name }} field rules, row by row.</h2></div>
        </div>
        <div class="grid two">
          <div class="card">
            <h3>Checks that run</h3>
            <ul class="checklist">
              @for (item of platform().what; track item) { <li>{{ item }}</li> }
            </ul>
          </div>
          <div class="card">
            <h3>What you get back</h3>
            <ul class="checklist">
              @for (item of platform().fixes; track item) { <li>{{ item }}</li> }
            </ul>
          </div>
        </div>
        <div class="note">Need to process many files at once? <a routerLink="/register">Create a free account</a> and queue a bulk job on the <a routerLink="/dashboard">dashboard</a>.</div>
      </div>
    </section>

    <section class="section">
      <div class="container prose" style="max-width:900px">
        <div class="eyebrow">Before you import</div>
        <h2>{{ platform().name }} import errors to check first.</h2>
        @for (paragraph of platform().overview; track paragraph) {
          <p>{{ paragraph }}</p>
        }
        <h3>Common {{ platform().name }} CSV errors</h3>
        <ul>
          @for (item of platform().commonErrors; track item) {
            <li>{{ item }}</li>
          }
        </ul>
      </div>
    </section>

    <section class="section" id="faq">
      <div class="container" style="max-width:860px">
        <div class="section-head"><div><div class="eyebrow">FAQ</div><h2>{{ platform().name }} import questions.</h2></div></div>
        <div class="faq">
          @for (item of platform().faqs; track item.q; let first = $first) {
            <details [attr.open]="first ? '' : null">
              <summary>{{ item.q }}</summary>
              <p>{{ item.a }}</p>
            </details>
          }
        </div>
      </div>
    </section>

    <section class="section">
      <div class="container">
        <div class="section-head">
          <div><div class="eyebrow">Other destinations</div><h2>Validate for a different platform.</h2></div>
        </div>
        <div class="grid">
          @for (p of otherPlatforms(); track p.key) {
            <a class="card" [routerLink]="routeFor(p.key)">
              <div class="ic">{{ p.icon }}</div><h3>{{ p.name }}</h3><p>{{ p.blurb }}</p>
              <div class="meta"><span class="tag">{{ p.tag }}</span><span>Validator</span></div>
            </a>
          }
        </div>
      </div>
    </section>
  `,
  styles: [`
    .checklist { list-style:none; padding:0; margin:14px 0 0; }
    .checklist li { color:var(--muted); font-size:13.5px; padding:8px 0 8px 24px; position:relative; border-top:1px solid var(--line); }
    .checklist li:first-child { border-top:0; }
    .checklist li:before { content:"✓"; position:absolute; left:0; color:var(--green); font-weight:800; }
    .note { margin-top:22px; border:1px dashed var(--line); border-radius:14px; padding:14px 16px; color:var(--muted); font-size:13px; }
    .note a { color:var(--cyan); }
  `]
})
export class ValidatorPage {
  readonly allPlatforms = PLATFORMS;
  readonly platform = signal<PlatformMeta>(GENERIC_PLATFORM);
  readonly text = signal('');
  readonly fileName = signal('');
  readonly fileSize = signal('');
  readonly busy = signal(false);
  readonly error = signal('');
  readonly result = signal<AnalysisResult | null>(null);
  readonly filter = signal<'all' | 'error' | 'warning'>('all');
  readonly dragging = signal(false);

  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly api = inject(ApiService);
  private readonly toast = inject(ToastService);

  constructor() {
    this.route.data.subscribe(data => {
      this.platform.set(platformByKey(data['platform'] as string));
      this.reset();
    });
  }

  filteredIssues(): AnalysisIssue[] {
    const value = this.filter();
    const issues = this.result()?.issues ?? [];
    return value === 'all' ? issues : issues.filter(i => i.severity === value);
  }

  otherPlatforms(): PlatformMeta[] {
    const key = this.platform().key;
    const rest = PLATFORMS.filter(p => p.key !== key);
    return key === 'generic' ? rest : [GENERIC_PLATFORM, ...rest];
  }

  routeFor(key: string): string {
    return key === 'generic' ? '/validator' : `/${key}-csv-validator`;
  }

  changePlatform(key: string): void {
    this.router.navigateByUrl(this.routeFor(key));
  }

  onFile(event: Event): void {
    const input = event.target as HTMLInputElement;
    this.load(input.files?.[0]);
  }

  onSpace(event: Event, input: HTMLInputElement): void {
    preventDefaultUnlessReplay(event);
    input.click();
  }

  onDrag(event: DragEvent, active: boolean): void {
    preventDefaultUnlessReplay(event);
    this.dragging.set(active);
  }

  onDrop(event: DragEvent): void {
    preventDefaultUnlessReplay(event);
    this.dragging.set(false);
    this.load(event.dataTransfer?.files?.[0]);
  }

  private async load(file?: File): Promise<void> {
    if (!file) return;
    this.error.set('');
    this.result.set(null);
    try {
      const content = await readFileText(file);
      this.text.set(content);
      this.fileName.set(file.name);
      this.fileSize.set(this.sizeLabel(file.size));
    } catch (err) {
      this.error.set((err as Error).message);
    }
  }

  useSample(): void {
    const sample = SAMPLES[this.platform().key] ?? SAMPLES['generic'];
    this.text.set(sample);
    this.fileName.set('sample-' + this.platform().key + '.csv');
    this.fileSize.set(this.sizeLabel(new Blob([sample]).size));
    this.error.set('');
    this.result.set(null);
  }

  reset(): void {
    this.text.set('');
    this.fileName.set('');
    this.fileSize.set('');
    this.result.set(null);
    this.error.set('');
    this.filter.set('all');
  }

  run(): void {
    if (!this.text()) return;
    this.busy.set(true);
    this.error.set('');
    this.api.validate(this.text(), this.platform().key).subscribe({
      next: result => {
        this.result.set(result);
        this.busy.set(false);
        this.toast.show(`Analysis complete — ${result.errors} errors, ${result.warnings} warnings.`);
      },
      error: err => {
        this.busy.set(false);
        this.error.set(this.apiError(err));
      }
    });
  }

  downloadCorrected(): void {
    const result = this.result();
    if (!result) return;
    const base = (this.fileName() || 'import').replace(/\.(csv|tsv|txt)$/i, '');
    downloadText(`importguard_corrected_${base}.csv`, result.correctedCsv);
    this.toast.show('Corrected CSV downloaded.');
  }

  downloadReport(): void {
    const result = this.result();
    if (!result) return;
    const escape = (value: string) => `"${String(value ?? '').replace(/"/g, '""')}"`;
    const lines = [
      `# ImportGuard diagnostic report — ${result.profile}`,
      `# Rows: ${result.rows} | Errors: ${result.errors} | Warnings: ${result.warnings} | Ready: ${result.readiness}%`,
      'severity,check,row,column,message,value',
      ...result.issues.map(i => [i.severity, i.type, i.row, i.column, i.message, i.value].map(escape).join(','))
    ];
    const base = (this.fileName() || 'import').replace(/\.(csv|tsv|txt)$/i, '');
    downloadText(`importguard_report_${base}.csv`, lines.join('\r\n'));
    this.toast.show('Diagnostics report downloaded.');
  }

  private apiError(err: unknown): string {
    const anyErr = err as { status?: number; error?: { message?: string }; message?: string };
    if (anyErr?.status === 0) {
      return 'The ImportGuard API is unavailable. Check your connection and try again.';
    }
    return anyErr?.error?.message || anyErr?.message || 'Unexpected error.';
  }

  private sizeLabel(bytes: number): string {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }
}

import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ApiService } from '../core/api.service';
import { TypeResult } from '../core/config';
import { TYPES_SAMPLE } from '../core/sample-data';
import { downloadText, readFileText } from '../core/file-utils';
import { preventDefaultUnlessReplay } from '../core/event-utils';
import { ToastService } from '../core/toast.service';

@Component({
  selector: 'app-types',
  imports: [RouterLink],
  template: `
    <section class="container pagehead">
      <div class="crumbs"><a routerLink="/">Home</a> / <a routerLink="/tools">Tools</a> / Data type checker</div>
      <div class="eyebrow">Column profiling</div>
      <h1>Data Type Checker</h1>
      <p>See what each column really contains: integers, decimals, dates, booleans or mixed text. Find numbers stored as text and inconsistent dates, then export a normalised CSV.</p>
    </section>

    <section class="container">
      <div class="workbench">
        <div class="wb-head"><h2>Profile every column</h2><span class="wb-badge">Mixed-type detection</span></div>
        <div class="wb-body">
          <div class="drop" role="button" tabindex="0" [class.drag]="dragging()" (click)="fileInput.click()"
               (keydown.enter)="fileInput.click()" (keydown.space)="onSpace($event, fileInput)"
               (dragover)="onDrag($event, true)" (dragleave)="onDrag($event, false)" (drop)="onDrop($event)">
            <div>
              <div class="drop-icon">▤</div>
              <strong>{{ fileName() || 'Drop a CSV or click to browse' }}</strong>
              <span>{{ !fileName() ? 'CSV or TSV · every column is inspected' : result() ? 'Profiled · results below' : 'Ready to profile' }}</span>
            </div>
          </div>
          <input #fileInput type="file" accept=".csv,.tsv,.txt" class="hidden" (change)="onFile($event)" />

          <div class="controls">
            <button class="btn" type="button" (click)="useSample()">Use sample data</button>
            <button class="btn ghost" type="button" (click)="reset()">Reset</button>
            @if (result()) {
              <button class="btn primary" type="button" (click)="download()">Download fixed CSV</button>
            }
          </div>

          @if (error()) {
            <div class="result-note error">
              <b style="color:var(--red)">Could not profile this file.</b> {{ error() }}
            </div>
          }

          @if (result(); as r) {
            <div class="results">
              <div class="summary">
                <div class="stat"><span>Columns</span><b>{{ r.columns.length }}</b></div>
                <div class="stat bad"><span>Flagged</span><b>{{ flagged() }}</b></div>
                <div class="stat good"><span>Clean</span><b>{{ r.columns.length - flagged() }}</b></div>
                <div class="stat"><span>Fixable</span><b>{{ fixable() }}</b></div>
              </div>
              <div class="result-note"><b>Column profile</b> · the detected type is the most common value kind. Issues show mixed types and date inconsistencies that can break an import.</div>
              <div class="tablewrap">
                <table>
                  <thead><tr><th>Column</th><th>Detected type</th><th>Filled</th><th>Example</th><th>Issue</th><th>Auto-fix</th></tr></thead>
                  <tbody>
                    @for (column of r.columns; track column.name) {
                      <tr>
                        <td><strong>{{ column.name }}</strong></td>
                        <td><span class="badge" [class.ok]="!column.issue" [class.warn]="column.issue">{{ column.detected }}</span></td>
                        <td class="mono">{{ column.filled }}</td>
                        <td class="mono">{{ column.example || '—' }}</td>
                        <td>{{ column.issue || 'No issue detected' }}</td>
                        <td>{{ column.fixable ? 'Yes' : '—' }}</td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
              <div class="controls">
                <button class="btn primary" type="button" (click)="download()">Download normalised CSV</button>
              </div>
            </div>
          }
        </div>
      </div>
      <div class="note">The fixed export trims cells, converts decimal commas to dots and normalises recognised dates to ISO.</div>
    </section>

    <section class="section">
      <div class="container">
        <div class="section-head"><div><div class="eyebrow">What it catches</div><h2>Small type problems, big import failures.</h2></div></div>
        <div class="grid">
          <div class="card"><div class="ic">12</div><h3>Numbers stored as text</h3><p>Leading spaces or commas in numeric columns are a common reason a price column is imported as text.</p></div>
          <div class="card"><div class="ic">◷</div><h3>Mixed date formats</h3><p>ISO, DD/MM/YYYY and month names in the same column are detected and normalised.</p></div>
          <div class="card"><div class="ic">⇅</div><h3>Mixed column types</h3><p>A quantity column with “five” in one row will be flagged before the importer fails.</p></div>
        </div>
      </div>
    </section>
  `,
  styles: [`
    .note { margin-top:22px; border:1px dashed var(--line); border-radius:14px; padding:14px 16px; color:var(--muted); font-size:13px; }
  `]
})
export class TypesPage {
  readonly result = signal<TypeResult | null>(null);
  readonly fileName = signal('');
  readonly dragging = signal(false);
  readonly error = signal('');

  private readonly api = inject(ApiService);
  private readonly toast = inject(ToastService);

  flagged(): number {
    return this.result()?.columns.filter(c => !!c.issue).length ?? 0;
  }

  fixable(): number {
    return this.result()?.columns.filter(c => c.fixable).length ?? 0;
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
    try {
      const text = await readFileText(file);
      this.fileName.set(file.name);
      this.run(text);
    } catch (err) {
      this.error.set((err as Error).message);
    }
  }

  useSample(): void {
    this.fileName.set('sample-types.csv');
    this.run(TYPES_SAMPLE);
  }

  private run(text: string): void {
    this.error.set('');
    this.api.types(text).subscribe({
      next: result => this.result.set(result),
      error: err => this.error.set(this.apiError(err))
    });
  }

  download(): void {
    const result = this.result();
    if (!result) return;
    downloadText('importguard_types_fixed.csv', result.csv);
    this.toast.show('Normalised CSV downloaded.');
  }

  reset(): void {
    this.fileName.set('');
    this.result.set(null);
    this.error.set('');
  }

  private apiError(err: unknown): string {
    const anyErr = err as { status?: number; error?: { message?: string }; message?: string };
    if (anyErr?.status === 0) return 'The ImportGuard API is unavailable. Check your connection and try again.';
    return anyErr?.error?.message || anyErr?.message || 'Unexpected error.';
  }
}

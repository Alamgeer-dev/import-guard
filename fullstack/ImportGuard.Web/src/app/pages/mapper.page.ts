import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ApiService } from '../core/api.service';
import { MapResult } from '../core/config';
import { SAMPLES } from '../core/sample-data';
import { downloadText, readFileText } from '../core/file-utils';
import { preventDefaultUnlessReplay } from '../core/event-utils';
import { ToastService } from '../core/toast.service';

@Component({
  selector: 'app-mapper',
  imports: [RouterLink],
  template: `
    <section class="container pagehead">
      <div class="crumbs"><a routerLink="/">Home</a> / <a routerLink="/tools">Tools</a> / Column mapping</div>
      <div class="eyebrow">Migration helper</div>
      <h1>CSV Column Mapping Studio</h1>
      <p>Map messy source headers to a destination template. ImportGuard suggests the mapping, you confirm it, and the preview updates instantly.</p>
    </section>

    <section class="container">
      <div class="workbench">
        <div class="wb-head">
          <h2>Build a destination-ready file</h2>
          <span class="wb-badge">Auto-suggested mapping</span>
        </div>
        <div class="wb-body">
          <div class="field" style="max-width:420px">
            <label for="template">Destination template</label>
            <select id="template" [value]="template()" (change)="changeTemplate($any($event.target).value)">
              <option value="shopify">Shopify Products</option>
              <option value="woocommerce">WooCommerce Products</option>
              <option value="hubspot">HubSpot Contacts</option>
              <option value="salesforce">Salesforce Leads</option>
              <option value="magento">Magento Products</option>
              <option value="generic">Generic (ID, Name, Email…)</option>
            </select>
          </div>

          <div class="drop" role="button" tabindex="0" [class.drag]="dragging()" (click)="fileInput.click()"
               (keydown.enter)="fileInput.click()" (keydown.space)="onSpace($event, fileInput)"
               (dragover)="onDrag($event, true)" (dragleave)="onDrag($event, false)" (drop)="onDrop($event)">
            <div>
              <div class="drop-icon">⇄</div>
              <strong>{{ fileName() || 'Drop a source CSV or click to browse' }}</strong>
              <span>{{ fileName() ? 'Mapping suggested from your headers' : 'CSV or TSV · original headers are untouched' }}</span>
            </div>
          </div>
          <input #fileInput type="file" accept=".csv,.tsv,.txt" class="hidden" (change)="onFile($event)" />

          <div class="controls">
            <button class="btn" type="button" (click)="useSample()">Use sample data</button>
            <button class="btn ghost" type="button" (click)="reset()">Reset</button>
            @if (result()) {
              <button class="btn primary" type="button" (click)="download()">Download mapped CSV</button>
            }
          </div>

          @if (error()) {
            <div class="result-note error">
              <b style="color:var(--red)">Mapping failed.</b> {{ error() }}
            </div>
          }

          @if (result(); as r) {
            <div class="results">
              <div class="result-note"><b>{{ r.targets.length }} destination fields</b> · {{ r.total }} row{{ r.total === 1 ? '' : 's' }} mapped · {{ r.sourceHeaders.length }} source columns detected. Pick a different source column for any field below.</div>

              <div class="mapgrid">
                @for (target of r.targets; track target) {
                  <div class="maprow">
                    <label [for]="'map-' + target">{{ target }}</label>
                    <select [id]="'map-' + target" (change)="setMapping(target, $any($event.target).value)">
                      <option value="">— leave empty —</option>
                      @for (header of r.sourceHeaders; track header) {
                        <option [value]="header" [selected]="mapping()[target] === header">{{ header }}</option>
                      }
                    </select>
                    <small>{{ mapping()[target] ? 'Mapped from “' + mapping()[target] + '”' : 'Not mapped' }}</small>
                  </div>
                }
              </div>

              <div class="tabs"><button class="tab active" type="button">Preview · first {{ r.rows.length }} rows</button></div>
              <div class="tablewrap">
                <table>
                  <thead><tr>@for (header of r.headers; track header) { <th>{{ header }}</th> }</tr></thead>
                  <tbody>
                    @for (row of r.rows; track $index) {
                      <tr>@for (cell of row; track $index) { <td class="mono">{{ cell || '—' }}</td> }</tr>
                    }
                  </tbody>
                </table>
              </div>
            </div>
          }
        </div>
      </div>
      <div class="note">Mapping runs on the API and only sends the pasted file content. Nothing is stored after the request.</div>
    </section>

    <section class="section">
      <div class="container">
        <div class="section-head"><div><div class="eyebrow">How mapping works</div><h2>Suggest, review, export.</h2></div></div>
        <div class="grid four">
          <div class="step"><div class="num">01 / DETECT</div><h3>Read the headers</h3><p>Every source column is compared to the destination template and its known aliases.</p></div>
          <div class="step"><div class="num">02 / SCORE</div><h3>Suggest a match</h3><p>Exact normalized matches win, then alias matches, then fuzzy substring matches.</p></div>
          <div class="step"><div class="num">03 / REVIEW</div><h3>Confirm the map</h3><p>Every destination field gets a dropdown, so nothing is mapped silently.</p></div>
          <div class="step"><div class="num">04 / EXPORT</div><h3>Download CSV</h3><p>The export uses the destination's column order and only the fields you mapped.</p></div>
        </div>
      </div>
    </section>
  `,
  styles: [`
    .note { margin-top:22px; border:1px dashed var(--line); border-radius:14px; padding:14px 16px; color:var(--muted); font-size:13px; }
  `]
})
export class MapperPage {
  readonly template = signal('shopify');
  readonly mapping = signal<Record<string, string>>({});
  readonly result = signal<MapResult | null>(null);
  readonly fileName = signal('');
  readonly dragging = signal(false);
  readonly error = signal('');

  private readonly api = inject(ApiService);
  private readonly toast = inject(ToastService);
  private text = '';
  private requestId = 0;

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
      this.text = await readFileText(file);
      this.fileName.set(file.name);
      this.remap();
    } catch (err) {
      this.error.set((err as Error).message);
    }
  }

  useSample(): void {
    this.text = SAMPLES['shopify'];
    this.fileName.set('sample-shopify.csv');
    this.remap();
  }

  changeTemplate(template: string): void {
    this.template.set(template);
    this.mapping.set({});
    if (this.text) this.remap();
  }

  setMapping(target: string, source: string): void {
    const next = { ...this.mapping() };
    if (source) next[target] = source;
    else delete next[target];
    this.mapping.set(next);
    this.remap(true);
  }

  private remap(keepMapping = false): void {
    if (!this.text) return;
    const id = ++this.requestId;
    this.error.set('');
    const payload = keepMapping ? this.mapping() : undefined;
    this.api.map(this.text, this.template(), payload).subscribe({
      next: result => {
        if (id !== this.requestId) return;
        this.result.set(result);
        if (!keepMapping) this.mapping.set(result.mapping ?? {});
      },
      error: err => {
        if (id !== this.requestId) return;
        this.error.set(this.apiError(err));
      }
    });
  }

  download(): void {
    const result = this.result();
    if (!result) return;
    downloadText(`importguard_mapped_${this.template()}.csv`, result.csv);
    this.toast.show('Mapped CSV downloaded.');
  }

  reset(): void {
    this.text = '';
    this.fileName.set('');
    this.mapping.set({});
    this.result.set(null);
    this.error.set('');
  }

  private apiError(err: unknown): string {
    const anyErr = err as { status?: number; error?: { message?: string }; message?: string };
    if (anyErr?.status === 0) return 'The ImportGuard API is unavailable. Check your connection and try again.';
    return anyErr?.error?.message || anyErr?.message || 'Unexpected error.';
  }
}

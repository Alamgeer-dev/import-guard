import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ApiService, EncodingOptions } from '../core/api.service';
import { ENCODING_SAMPLE } from '../core/sample-data';
import { downloadText } from '../core/file-utils';
import { ToastService } from '../core/toast.service';

@Component({
  selector: 'app-encoding',
  imports: [RouterLink],
  template: `
    <section class="container pagehead">
      <div class="crumbs"><a routerLink="/">Home</a> / <a routerLink="/tools">Tools</a> / Encoding repair</div>
      <div class="eyebrow">Repair bench</div>
      <h1>Encoding &amp; Formatting Repair</h1>
      <p>Paste a broken export or load a CSV. Repair mojibake (CafÃ© → Café), BOMs, stray whitespace and inconsistent line endings with a live before/after view.</p>
    </section>

    <section class="container">
      <div class="workbench">
        <div class="wb-head"><h2>Repair text</h2><span class="wb-badge">Live preview</span></div>
        <div class="wb-body">
          <div class="grid two" style="gap:16px">
            <div class="field">
              <label for="before">Before — broken text</label>
              <textarea id="before" [value]="text()" (input)="onInput($event)" spellcheck="false" placeholder="Paste a CSV row or the whole file here…"></textarea>
            </div>
            <div class="field">
              <label for="after">After — repaired preview</label>
              <textarea id="after" [value]="repaired()" readonly spellcheck="false" placeholder="The repaired text appears here."></textarea>
            </div>
          </div>

          <div class="checkrow"><input type="checkbox" id="mojibake" [checked]="options().fixMojibake" (change)="toggle('fixMojibake', $event)" /><label for="mojibake">Repair mojibake (UTF-8 read as Latin-1)</label></div>
          <div class="checkrow"><input type="checkbox" id="bom" [checked]="options().removeBom" (change)="toggle('removeBom', $event)" /><label for="bom">Remove byte-order mark (BOM)</label></div>
          <div class="checkrow"><input type="checkbox" id="trim" [checked]="options().trimCells" (change)="toggle('trimCells', $event)" /><label for="trim">Trim spaces around cell values</label></div>
          <div class="checkrow"><input type="checkbox" id="empty" [checked]="options().removeEmptyRows" (change)="toggle('removeEmptyRows', $event)" /><label for="empty">Remove empty rows</label></div>
          <div class="checkrow"><input type="checkbox" id="lines" [checked]="options().normalizeLines" (change)="toggle('normalizeLines', $event)" /><label for="lines">Use consistent CRLF line endings</label></div>

          <div class="controls">
            <button class="btn primary" type="button" [disabled]="!repaired()" (click)="download()">Download repaired CSV</button>
            <button class="btn" type="button" (click)="useSample()">Load sample</button>
            <button class="btn ghost" type="button" (click)="clear()">Clear</button>
          </div>
          @if (error()) {
            <div class="result-note" style="border-color:#ff708055;background:#ff70800d">
              <b style="color:var(--red)">Repair failed.</b> {{ error() }}
            </div>
          }
        </div>
      </div>
      <div class="note">The text never leaves your API. In the static build the same repair runs fully in the browser.</div>
    </section>

    <section class="section">
      <div class="container">
        <div class="section-head"><div><div class="eyebrow">Common breakage</div><h2>What the repair actually does.</h2></div></div>
        <div class="grid">
          <div class="card"><div class="ic">Ã</div><h3>Mojibake</h3><p>French, German, Spanish and emoji characters stored as two Latin-1 bytes are decoded back to UTF-8.</p></div>
          <div class="card"><div class="ic">◉</div><h3>Hidden BOM</h3><p>A BOM at the start of a file makes the first header invisible to some importers. It is stripped.</p></div>
          <div class="card"><div class="ic">␣</div><h3>Invisible spaces</h3><p>Leading and trailing spaces inside quoted cells are trimmed without breaking quoted fields.</p></div>
        </div>
      </div>
    </section>
  `,
  styles: [`
    .note { margin-top:22px; border:1px dashed var(--line); border-radius:14px; padding:14px 16px; color:var(--muted); font-size:13px; }
    textarea { min-height:220px; }
  `]
})
export class EncodingPage {
  readonly text = signal('');
  readonly repaired = signal('');
  readonly error = signal('');
  readonly options = signal<EncodingOptions>({
    fixMojibake: true,
    removeBom: true,
    trimCells: true,
    normalizeLines: true,
    removeEmptyRows: true
  });

  private readonly api = inject(ApiService);
  private readonly toast = inject(ToastService);
  private timer?: ReturnType<typeof setTimeout>;

  onInput(event: Event): void {
    this.text.set((event.target as HTMLTextAreaElement).value);
    this.schedule();
  }

  toggle(key: keyof EncodingOptions, event: Event): void {
    const checked = (event.target as HTMLInputElement).checked;
    this.options.update(value => ({ ...value, [key]: checked }));
    this.schedule();
  }

  private schedule(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => this.repair(), 320);
  }

  private repair(): void {
    const text = this.text();
    if (!text) {
      this.repaired.set('');
      return;
    }
    this.error.set('');
    this.api.encoding(text, this.options()).subscribe({
      next: result => this.repaired.set(result.text),
      error: err => this.error.set(this.apiError(err))
    });
  }

  useSample(): void {
    this.text.set(ENCODING_SAMPLE);
    this.schedule();
  }

  clear(): void {
    this.text.set('');
    this.repaired.set('');
    this.error.set('');
  }

  download(): void {
    downloadText('importguard_repaired.csv', this.repaired());
    this.toast.show('Repaired CSV downloaded.');
  }

  private apiError(err: unknown): string {
    const anyErr = err as { status?: number; error?: { message?: string }; message?: string };
    if (anyErr?.status === 0) return 'The API is not running. Start the Hono API (npm start in backend) at http://localhost:5080.';
    return anyErr?.error?.message || anyErr?.message || 'Unexpected error.';
  }
}

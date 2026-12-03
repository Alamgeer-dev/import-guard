import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PLATFORMS } from '../core/platforms';

@Component({
  selector: 'app-tools',
  imports: [RouterLink],
  template: `
    <section class="container page-hero">
      <div class="eyebrow">Tool directory</div>
      <h1>Every check between your file and a successful import.</h1>
      <p class="lead">Use the free single-file tools without an account. Sign in when you need bulk jobs, saved history and corrected downloads for many files at once.</p>
      <div class="hero-actions">
        <a class="btn primary" routerLink="/validator">Start with the validator</a>
        <a class="btn" routerLink="/pricing">Compare plans</a>
      </div>
    </section>

    <section class="section">
      <div class="container">
        <div class="section-head">
          <div><div class="eyebrow">Core tools</div><h2>Diagnose, map, repair.</h2></div>
        </div>
        <div class="grid">
          <a class="card feature" routerLink="/validator">
            <div class="ic">⌘</div><h3>Universal CSV Import Validator</h3>
            <p>Full structural and type diagnosis for any CSV, with destination-specific rules for six platforms.</p>
            <div class="meta"><span class="tag">Live</span><span>Single file</span></div>
          </a>
          <a class="card" routerLink="/column-mapper">
            <div class="ic">⇄</div><h3>CSV Column Mapping Studio</h3>
            <p>Automatically suggest mappings from your source headers to a destination template, then export.</p>
            <div class="meta"><span class="tag">Live</span><span>6 templates</span></div>
          </a>
          <a class="card" routerLink="/data-type-checker">
            <div class="ic">▤</div><h3>Data Type Checker</h3>
            <p>Profile every column, find mixed types and inconsistent dates, and download a normalised copy.</p>
            <div class="meta"><span class="tag">Live</span><span>Column profiling</span></div>
          </a>
          <a class="card" routerLink="/encoding-repair">
            <div class="ic">≋</div><h3>Encoding & Formatting Repair</h3>
            <p>Repair mojibake, BOM marks, stray whitespace and line endings with a live before/after view.</p>
            <div class="meta"><span class="tag">Live</span><span>UTF-8</span></div>
          </a>
        </div>
      </div>
    </section>

    <section class="section">
      <div class="container">
        <div class="section-head">
          <div><div class="eyebrow">Platform validators</div><h2>Rules from the destination system.</h2><p>Same engine, different required fields and validation rules.</p></div>
        </div>
        <div class="grid">
          @for (platform of platforms; track platform.key) {
            <a class="card" [routerLink]="route(platform.key)">
              <div class="ic">{{ platform.icon }}</div><h3>{{ platform.name }}</h3>
              <p>{{ platform.blurb }}</p>
              <div class="meta"><span class="tag">{{ platform.tag }}</span><span>Validator</span></div>
            </a>
          }
        </div>
      </div>
    </section>

    <section class="section">
      <div class="container">
        <div class="section-head">
          <div><div class="eyebrow">Bulk workflow</div><h2>Many files, one queued job.</h2></div>
        </div>
        <div class="grid four">
          <div class="step"><div class="num">AUTH</div><h3>Create an account</h3><p>Email and password, JWT sessions, Free or Pro plan limits.</p></div>
          <div class="step"><div class="num">UPLOAD</div><h3>Queue a batch</h3><p>Select up to 5 files on Free, 50 on Pro, with per-plan size limits.</p></div>
          <div class="step"><div class="num">PROCESS</div><h3>Background worker</h3><p>A background worker validates each file and writes corrected CSV and report files.</p></div>
          <div class="step"><div class="num">DOWNLOAD</div><h3>Collect results</h3><p>Temporary files are cleaned automatically after the retention window.</p></div>
        </div>
        <div class="note">Bulk jobs require the ImportGuard API. Local development runs it at <code>http://localhost:5080</code>; deployed builds use the configured API URL.</div>
      </div>
    </section>
  `,
  styles: [`
    .page-hero { padding:64px 0 10px; }
    .page-hero h1 { font-size:clamp(32px,4.4vw,52px); line-height:1.08; letter-spacing:-1.8px; margin:14px 0 16px; max-width:900px; }
    .page-hero .lead { font-size:17px; }
    .note { margin-top:22px; border:1px dashed var(--line); border-radius:14px; padding:14px 16px; color:var(--muted); font-size:13px; }
    .note code { color:var(--cyan); }
  `]
})
export class ToolsPage {
  readonly platforms = PLATFORMS.filter(p => p.key !== 'generic');

  route(key: string): string {
    return `/${key}-csv-validator`;
  }
}

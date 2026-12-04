import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PLATFORMS } from '../core/platforms';

@Component({
  selector: 'app-home',
  imports: [RouterLink],
  template: `
    <section class="hero-band">
      <div class="container hero">
        <div class="hero-copy">
          <div class="eyebrow">◈ Data import intelligence — free online tools</div>
          <h1>Stop import errors<br><span class="gradient">before they happen.</span></h1>
          <p class="lead">Upload a spreadsheet, choose where it is going, and get a clear diagnosis — missing fields, bad prices, duplicate SKUs, mixed dates — plus a corrected file you can actually import.</p>
          <div class="hero-actions">
            <a class="btn primary" routerLink="/validator">Analyze my CSV →</a>
            <a class="btn" routerLink="/tools">Explore all tools</a>
          </div>
          <div class="trust">
            <span><b>✓</b> No sign-up required</span>
            <span><b>✓</b> Small files stay in your browser</span>
            <span><b>✓</b> Corrected file + full report</span>
          </div>
        </div>
        <div class="hero-side" aria-label="Common import problems and the free tools that fix them">
          <div class="hs-top">
            <div class="eyebrow">Before you import</div>
            <span class="hs-badge">Free tools</span>
          </div>
          <h2>Know the problem.<br>Use the right tool.</h2>
          <p class="hs-lead">Most failed imports are not random. They repeat a handful of fixable issues — and every one of them has a tool here.</p>
          <ul class="hs-list">
            <li>
              <span class="hs-ic">⌘</span>
              <div><strong>Missing or mismatched columns</strong><p>Validate required fields, then map old headers to your destination template.</p></div>
            </li>
            <li>
              <span class="hs-ic">▤</span>
              <div><strong>Prices, SKUs and duplicates</strong><p>Find invalid numbers, duplicate SKUs and broken image URLs before upload.</p></div>
            </li>
            <li>
              <span class="hs-ic">◷</span>
              <div><strong>Mixed dates and data types</strong><p>Detect numbers stored as text and several date formats in one column.</p></div>
            </li>
            <li>
              <span class="hs-ic">≋</span>
              <div><strong>Encoding and hidden characters</strong><p>Repair mojibake, BOM marks and stray spaces with a live before/after preview.</p></div>
            </li>
          </ul>
          <div class="hs-foot">
            <a class="btn sm primary" routerLink="/tools">Explore the tools →</a>
            <span class="hs-note">No sign-up · files stay private</span>
          </div>
        </div>
        <div class="hero-visual" aria-label="Example import readiness report">
          <div class="rp-head"><strong>Import readiness report</strong><span>products_export.csv</span></div>
          <div class="rp-stats">
            <div class="rp-stat bad"><b>18,420</b><span>Need correction</span></div>
            <div class="rp-stat good"><b>1,280</b><span>Valid rows</span></div>
            <div class="rp-stat err"><b>300</b><span>Errors</span></div>
          </div>
          <div class="rp-row"><span>Missing product title</span><div class="bar"><i style="width:78%"></i></div><b>320</b></div>
          <div class="rp-row"><span>Invalid price</span><div class="bar"><i style="width:51%"></i></div><b>210</b></div>
          <div class="rp-row"><span>Duplicate SKU</span><div class="bar"><i style="width:44%"></i></div><b>180</b></div>
          <div class="rp-row"><span>Invalid image URL</span><div class="bar"><i style="width:66%"></i></div><b>270</b></div>
          <div class="rp-row"><span>Missing variant data</span><div class="bar"><i style="width:72%"></i></div><b>300</b></div>
          <div class="rp-foot"><span>◉ Diagnostics complete</span><span>Download corrected file →</span></div>
        </div>
      </div>
    </section>

    <section class="section">
      <div class="container">
        <div class="section-head">
          <div>
            <div class="eyebrow">The problem</div>
            <h2>"Why won't my file import?"</h2>
            <p>Most tools clean a CSV. ImportGuard answers the actual question: is this file ready for the system you are sending it to, and exactly what will break?</p>
          </div>
        </div>
        <div class="grid four">
          <div class="card"><div class="ic">✕</div><h3>Shopify rejects it</h3><p>Missing handle, invalid variant price or duplicate SKU — find the exact row before Shopify does.</p></div>
          <div class="card"><div class="ic">◷</div><h3>Dates changed</h3><p>Five different date formats in one column? We detect and normalize them to ISO.</p></div>
          <div class="card"><div class="ic">⧉</div><h3>Duplicate customers</h3><p>Catch exact duplicates across emails, IDs and SKUs inside a single file.</p></div>
          <div class="card"><div class="ic">⌁</div><h3>CRM says no</h3><p>Required fields, emails and phone formats validated against HubSpot or Salesforce rules.</p></div>
        </div>
      </div>
    </section>

    <section class="section">
      <div class="container">
        <div class="section-head">
          <div>
            <div class="eyebrow">Flagship tools</div>
            <h2>Five tools. One clear workflow.</h2>
            <p>Start with a diagnosis, map the columns, fix the types and repair the encoding. Every tool gives you a downloadable result.</p>
          </div>
          <a class="btn sm" routerLink="/tools">View all tools →</a>
        </div>
        <div class="grid">
          <a class="card feature" routerLink="/validator" style="position:relative">
            <div class="ic">⌘</div><h3>Universal CSV Import Validator</h3>
            <p>Detect columns, validate required fields, prices, emails, URLs, duplicates and dates for any destination.</p>
            <div class="meta"><span class="tag">Most used</span><span>CSV · XLSX (static)</span></div>
          </a>
          <a class="card" routerLink="/shopify-csv-validator">
            <div class="ic">S</div><h3>Shopify Product CSV Validator</h3>
            <p>Shopify-specific required fields, variants, SKUs, prices and image URLs — checked in one pass.</p>
            <div class="meta"><span class="tag">Platform</span><span>Shopify</span></div>
          </a>
          <a class="card" routerLink="/column-mapper">
            <div class="ic">⇄</div><h3>CSV Column Mapping Studio</h3>
            <p>Map old column names to a destination template automatically, preview the result and export.</p>
            <div class="meta"><span class="tag">Migration</span><span>5 templates</span></div>
          </a>
          <a class="card" routerLink="/data-type-checker">
            <div class="ic">▤</div><h3>Data Type Checker</h3>
            <p>Find mixed column types, numbers stored as text and inconsistent date formats — then auto-fix.</p>
            <div class="meta"><span class="tag">Repair</span><span>Column profiling</span></div>
          </a>
          <a class="card" routerLink="/encoding-repair">
            <div class="ic">≋</div><h3>Encoding & Formatting Repair</h3>
            <p>Repair mojibake, BOM marks, stray spaces and broken line endings with a live before/after preview.</p>
            <div class="meta"><span class="tag">Repair</span><span>UTF-8</span></div>
          </a>
          <a class="card" routerLink="/guides">
            <div class="ic">☰</div><h3>Import Guides</h3>
            <p>Short, practical guides for the errors people search for most — with the fix attached.</p>
            <div class="meta"><span class="tag">Resources</span><span>SEO library</span></div>
          </a>
        </div>
      </div>
    </section>

    <section class="section">
      <div class="container">
        <div class="section-head">
          <div>
            <div class="eyebrow">Platform validators</div>
            <h2>Built for the destination, not just the file.</h2>
            <p>Each validator uses the field rules of the platform you are importing into, so the report tells you what that system will actually reject.</p>
          </div>
        </div>
        <div class="grid">
          @for (platform of platforms; track platform.key) {
            <a class="card" [routerLink]="platformRoute(platform.key)">
              <div class="ic">{{ platform.icon }}</div><h3>{{ platform.name }}</h3>
              <p>{{ platform.blurb }}</p>
              <div class="meta"><span class="tag">{{ platform.tag }}</span></div>
            </a>
          }
          <a class="card" routerLink="/validator">
            <div class="ic">+</div><h3>Generic / any system</h3>
            <p>Universal structural, type and encoding checks for any CSV.</p>
            <div class="meta"><span class="tag">Universal</span></div>
          </a>
        </div>
      </div>
    </section>

    <section class="section">
      <div class="container">
        <div class="section-head">
          <div>
            <div class="eyebrow">How it works</div>
            <h2>From broken file to clean import in four steps.</h2>
          </div>
        </div>
        <div class="grid four">
          <div class="step"><div class="num">01 / UPLOAD</div><h3>Drop your file</h3><p>CSV or TSV. Small files are processed by the API in one request.</p></div>
          <div class="step"><div class="num">02 / CHOOSE</div><h3>Pick the destination</h3><p>Shopify, WooCommerce, HubSpot, Salesforce, Magento or a generic import.</p></div>
          <div class="step"><div class="num">03 / DIAGNOSE</div><h3>Read the report</h3><p>Every issue with the row, column, severity and the value that caused it.</p></div>
          <div class="step"><div class="num">04 / FIX</div><h3>Download &amp; import</h3><p>Get a corrected CSV plus a full diagnostic report for your team.</p></div>
        </div>
      </div>
    </section>

    <section class="section">
      <div class="container">
        <div class="cta-band">
          <div>
            <div class="eyebrow">Full-stack, private by default</div>
            <h2>Stop guessing. Start your next import with a clean file.</h2>
            <p>Free single-file validation, or sign in for bulk jobs with per-file reports and corrected downloads.</p>
          </div>
          <div class="hero-actions" style="margin:0">
            <a class="btn primary" routerLink="/validator">Validate a file</a>
            <a class="btn" routerLink="/register">Create free account</a>
          </div>
        </div>
      </div>
    </section>
  `,
  styles: [`
    .cta-band h2 { margin:10px 0 8px; }
  `]
})
export class HomePage {
  readonly platforms = PLATFORMS;

  platformRoute(key: string): string {
    return key === 'generic' ? '/validator' : `/${key}-csv-validator`;
  }
}

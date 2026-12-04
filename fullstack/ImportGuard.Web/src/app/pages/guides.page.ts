import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-guides',
  imports: [RouterLink],
  template: `
    <section class="container pagehead">
      <div class="crumbs"><a routerLink="/">Home</a> / Guides</div>
      <div class="eyebrow">Resources</div>
      <h1>Import guides for the errors people search for most.</h1>
      <p>Short, practical explanations of why an import fails and what to fix first. Every guide maps to a tool in ImportGuard.</p>
    </section>

    <section class="section">
      <div class="container">
        <div class="grid">
          <a class="card" routerLink="/shopify-csv-validator">
            <div class="ic">S</div><h3>Why does Shopify say “invalid variant”?</h3>
            <p>Variant SKU, price and option columns must line up. The usual causes are an empty title, a duplicated SKU and a price with a currency symbol.</p>
            <div class="meta"><span class="tag">Shopify</span><span>7 min read</span></div>
          </a>
          <a class="card" routerLink="/validator">
            <div class="ic">✕</div><h3>The five CSV errors that break every import</h3>
            <p>Empty required fields, ragged rows, mixed dates, duplicate identifiers and numbers stored as text account for most failed imports.</p>
            <div class="meta"><span class="tag">Fundamentals</span><span>6 min read</span></div>
          </a>
          <a class="card" routerLink="/data-type-checker">
            <div class="ic">◷</div><h3>How to fix mixed date formats in a CSV</h3>
            <p>When one column contains 2026-01-05, 05/06/2026 and 13/02/2026, every importer guesses differently. Normalise to ISO before upload.</p>
            <div class="meta"><span class="tag">Dates</span><span>5 min read</span></div>
          </a>
          <a class="card" routerLink="/encoding-repair">
            <div class="ic">Ã</div><h3>Why “Café” became “CafÃ©”</h3>
            <p>UTF-8 bytes read as Latin-1 produce mojibake. The repair is a re-decode, not a find-and-replace over every accented character.</p>
            <div class="meta"><span class="tag">Encoding</span><span>4 min read</span></div>
          </a>
          <a class="card" routerLink="/column-mapper">
            <div class="ic">⇄</div><h3>Migrating from one platform to another</h3>
            <p>Destination templates use different column names. Map source headers to the target schema and export before importing.</p>
            <div class="meta"><span class="tag">Migration</span><span>8 min read</span></div>
          </a>
          <a class="card" routerLink="/hubspot-csv-validator">
            <div class="ic">H</div><h3>HubSpot contact import checklist</h3>
            <p>Email is the identity field. Validate format, remove duplicates inside the file and clean names before the contact importer runs.</p>
            <div class="meta"><span class="tag">CRM</span><span>5 min read</span></div>
          </a>
        </div>
      </div>
    </section>

    <section class="section">
      <div class="container prose" style="max-width:820px">
        <div class="eyebrow">The workflow</div>
        <h2>Diagnose before you clean.</h2>
        <p>The most common mistake is opening a file and manually fixing the first visible problem. ImportGuard works in the opposite order: profile the whole file, list every issue with its row and column, then generate a corrected copy. That way you fix the file once instead of re-importing five times.</p>
        <h3>1. Start with the destination</h3>
        <p>A file can be valid for a generic import and invalid for Shopify, because the destination defines required fields. Choose the platform first so the report reflects the rules that will actually be applied.</p>
        <h3>2. Read severity, not just the count</h3>
        <p>Errors block the import; warnings usually do not. Fix errors first, then decide whether the warnings matter for your destination. The readiness score is a quick summary, not a guarantee.</p>
        <h3>3. Download the corrected file</h3>
        <p>The corrected export normalises dates and prices, trims whitespace and repairs encoding. It preserves your column order, so it can be imported directly.</p>
      </div>
    </section>

    <section class="section" id="faq">
      <div class="container" style="max-width:860px">
        <div class="section-head"><div><div class="eyebrow">FAQ</div><h2>Frequently asked questions.</h2></div></div>
        <div class="faq">
          <details open><summary>Is my file uploaded to a server?</summary><p>Single-file tools send the file text to the ImportGuard API so it can be validated. Bulk jobs store files temporarily in the ImportGuard database until they expire. The static ImportGuard build processes everything in the browser. Either way, nothing is sent to a third party.</p></details>
          <details><summary>Which platforms are supported?</summary><p>Shopify, WooCommerce, HubSpot, Salesforce and Magento have destination profiles, plus a generic profile for any other CSV.</p></details>
          <details><summary>Does it support Excel files?</summary><p>The API accepts CSV and TSV text. Convert XLSX to CSV first, or use the static build which includes SheetJS for XLSX import.</p></details>
          <details><summary>What does the readiness score mean?</summary><p>It is 100% minus the share of rows with at least one error, rounded. A file with 0 errors scores 100%. Warnings do not reduce the score.</p></details>
          <details><summary>Do you store my data?</summary><p>Bulk job files are stored temporarily and removed by the cleanup process after 24 hours. The single-file endpoints do not persist anything.</p></details>
        </div>
      </div>
    </section>
  `,
  styles: [`
    .pagehead { padding:64px 0 10px; }
    .pagehead h1 { font-size:clamp(32px,4.4vw,52px); line-height:1.08; letter-spacing:-1.8px; margin:14px 0 16px; max-width:900px; }
  `]
})
export class GuidesPage {}

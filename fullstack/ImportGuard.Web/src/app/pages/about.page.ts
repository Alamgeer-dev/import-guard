import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-about',
  imports: [RouterLink],
  template: `
    <section class="container pagehead">
      <div class="crumbs"><a routerLink="/">Home</a> / About</div>
      <div class="eyebrow">About ImportGuard</div>
      <h1>Make every data import successful.</h1>
      <p>ImportGuard is a validation and repair toolkit for people who move data between systems. It exists because “the CSV is broken” is not a useful error message.</p>
    </section>

    <section class="section">
      <div class="container grid two">
        <div class="card">
          <h3>The direction</h3>
          <p>Start with the destination, not the file. Every report frames issues in terms of what the receiving system will reject, then gives you a corrected copy in the same column order.</p>
        </div>
        <div class="card">
          <h3>The architecture</h3>
          <p>Angular 21 front end and a Hono.js API running together on Cloudflare Workers, with D1 for accounts and job metadata plus temporary file storage with retention cleanup.</p>
        </div>
      </div>
    </section>

    <section class="section" id="privacy">
      <div class="container prose" style="max-width:860px">
        <div class="eyebrow">Privacy first</div>
        <h2>Your data is not the product.</h2>
        <p>ImportGuard does not use third-party analytics, advertising pixels or external file processing. Single-file requests are sent to the ImportGuard API, validated in memory and returned immediately. Bulk job files are stored temporarily for validation and corrected-file generation, then deleted automatically after 24 hours.</p>
        <p>Traffic is measured with a small first-party counter: the page path, the referring site, an approximate country, device and browser type are stored against a salted hash of your IP address and user agent, which is reset every day. This helps us see which guides and tools are useful. There are no tracking cookies, no cross-site identifiers and no profiles, and the records are deleted automatically after 180 days.</p>
        <ul>
          <li>No file contents are logged.</li>
          <li>No model training, no third-party processors or ad networks.</li>
          <li>No analytics cookies, fingerprinting or cross-site tracking.</li>
          <li>Temporary job files expire automatically.</li>
          <li>Single-file tools do not keep a copy of your file.</li>
        </ul>

        <h2 id="contact">Contact</h2>
        <p>Questions about the build, a destination profile you need, or the API integration? Reach out at <code>hello@importguard.local</code>. This is a prototype build, so the address is intentionally local-only.</p>

        <h2>What is intentionally not included</h2>
        <p>Billing, email verification and production secret management are out of scope for this prototype. The JWT secret and limits are configured with environment variables; replace the dev defaults before deploying anywhere public.</p>
      </div>
    </section>

    <section class="section">
      <div class="container">
        <div class="cta-band">
          <div><div class="eyebrow">Try it</div><h2>Run a report on your next import.</h2><p>Start with the universal validator, then move to a platform profile when you know the destination.</p></div>
          <div class="hero-actions" style="margin:0">
            <a class="btn primary" routerLink="/validator">Open validator</a>
            <a class="btn" routerLink="/pricing">See plans</a>
          </div>
        </div>
      </div>
    </section>
  `,
  styles: [`
    .pagehead { padding:64px 0 10px; }
    .pagehead h1 { font-size:clamp(32px,4.4vw,52px); line-height:1.08; letter-spacing:-1.8px; margin:14px 0 16px; max-width:900px; }
  `]
})
export class AboutPage {}

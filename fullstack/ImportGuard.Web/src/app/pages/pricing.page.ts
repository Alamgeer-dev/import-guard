import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-pricing',
  imports: [RouterLink],
  template: `
    <section class="container pagehead">
      <div class="crumbs"><a routerLink="/">Home</a> / Pricing</div>
      <div class="eyebrow">Plans</div>
      <h1>Free for single files. Pro for bulk jobs.</h1>
      <p>The tools are free. Accounts add queued bulk validation, saved job history and downloadable corrected files for every upload.</p>
    </section>

    <section class="container" style="padding-bottom:20px">
      <div class="grid">
        <div class="price">
          <h3>Free</h3>
          <p class="sub">For a quick check before one import.</p>
          <div class="amount">$0<small> / forever</small></div>
          <ul>
            <li>All single-file validators</li>
            <li>Up to 1 MB of text per anonymous request</li>
            <li>Bulk jobs: 5 files, 5 MB per job</li>
            <li>Corrected CSV and diagnostics report</li>
            <li>Local file retention: 24 hours</li>
          </ul>
          <a class="btn" routerLink="/register" style="width:100%">Create free account</a>
        </div>
        <div class="price hot">
          <span class="ribbon">MOST POPULAR</span>
          <h3>Pro</h3>
          <p class="sub">For teams migrating a catalogue.</p>
          <div class="amount">$29<small> / month</small></div>
          <ul>
            <li>Everything in Free</li>
            <li>Bulk jobs: 50 files, 50 MB per job</li>
            <li>Per-file readiness scores and reports</li>
            <li>Priority background processing</li>
            <li>Plan limits enforced by the API</li>
          </ul>
          <a class="btn primary" routerLink="/register" style="width:100%">Start with Free</a>
        </div>
        <div class="price">
          <h3>Business</h3>
          <p class="sub">For recurring imports and automation.</p>
          <div class="amount">Let's talk</div>
          <ul>
            <li>Everything in Pro</li>
            <li>Custom destination profiles</li>
            <li>SSO and role-based access</li>
            <li>Dedicated deployment</li>
            <li>API integration support</li>
          </ul>
          <a class="btn" routerLink="/about" style="width:100%">Contact us</a>
        </div>
      </div>
      <div class="note">This build ships with Free limits configured through environment variables. Upgrading a user's plan is a database field change; billing is intentionally not included.</div>
    </section>

    <section class="section">
      <div class="container" style="max-width:860px">
        <div class="section-head"><div><div class="eyebrow">Plan details</div><h2>What the API enforces.</h2></div></div>
        <div class="kv"><div class="k">Anonymous</div><div class="v">Single-file tools work without an account, up to the anonymous text limit. No history is kept.</div></div>
        <div class="kv"><div class="k">Free</div><div class="v">5 files and 5 MB per bulk job. Corrected files and reports expire after the retention window.</div></div>
        <div class="kv"><div class="k">Pro</div><div class="v">50 files and 50 MB per bulk job. Intended for catalogue and CRM migrations.</div></div>
        <div class="kv"><div class="k">Storage</div><div class="v">Job files live under <code>App_Data/jobs</code> on the API host and are deleted by the cleanup worker.</div></div>
      </div>
    </section>
  `,
  styles: [`
    .pagehead { padding:64px 0 10px; }
    .pagehead h1 { font-size:clamp(32px,4.4vw,52px); line-height:1.08; letter-spacing:-1.8px; margin:14px 0 16px; max-width:900px; }
    .note { margin-top:22px; border:1px dashed var(--line); border-radius:14px; padding:14px 16px; color:var(--muted); font-size:13px; }
    .note code { color:var(--cyan); }
  `]
})
export class PricingPage {}

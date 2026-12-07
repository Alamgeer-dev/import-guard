import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { GUIDES, GUIDES_FAQ } from '../core/guides';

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
          @for (guide of guides; track guide.slug) {
            <a class="card" [routerLink]="['/guides', guide.slug]">
              <div class="ic">{{ guide.icon }}</div>
              <h3>{{ guide.title }}</h3>
              <p>{{ guide.summary }}</p>
              <div class="meta"><span class="tag">{{ guide.category }}</span><span>{{ guide.readTime }} min read</span></div>
            </a>
          }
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
          @for (item of faqs; track item.q; let first = $first) {
            <details [attr.open]="first ? '' : null">
              <summary>{{ item.q }}</summary>
              <p>{{ item.a }}</p>
            </details>
          }
        </div>
      </div>
    </section>
  `,
  styles: [`
    .pagehead { padding:64px 0 10px; }
    .pagehead h1 { font-size:clamp(32px,4.4vw,52px); line-height:1.08; letter-spacing:-1.8px; margin:14px 0 16px; max-width:900px; }
  `]
})
export class GuidesPage {
  readonly guides = GUIDES;
  readonly faqs = GUIDES_FAQ;
}

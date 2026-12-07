import { Component, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { GUIDES, GuideArticle, guideBySlug } from '../core/guides';

@Component({
  selector: 'app-guide',
  imports: [RouterLink],
  template: `
    @if (guide(); as g) {
      <section class="container pagehead">
        <div class="crumbs"><a routerLink="/">Home</a> / <a routerLink="/guides">Guides</a> / {{ g.shortTitle }}</div>
        <div class="eyebrow">{{ g.category }} · {{ g.readTime }} min read</div>
        <h1>{{ g.title }}</h1>
        <p>{{ g.intro }}</p>
      </section>

      <section class="section">
        <div class="container prose" style="max-width:860px">
          @for (section of g.sections; track section.heading) {
            <h2>{{ section.heading }}</h2>
            @for (paragraph of section.body; track paragraph) {
              <p>{{ paragraph }}</p>
            }
            @if (section.list; as items) {
              <ul>
                @for (item of items; track item) { <li>{{ item }}</li> }
              </ul>
            }
          }

          <div class="card" style="margin:32px 0">
            <div class="eyebrow">Fix it faster</div>
            <h3 style="margin:10px 0 8px">{{ g.tool.label }}</h3>
            <p>Upload the file, read the row-by-row report and download a corrected CSV. No sign-up required for single files.</p>
            <div class="meta"><a class="btn primary sm" [routerLink]="g.tool.path">{{ g.tool.label }} →</a></div>
          </div>

          <h2 id="faq">Frequently asked questions</h2>
          <div class="faq">
            @for (item of g.faqs; track item.q; let first = $first) {
              <details [attr.open]="first ? '' : null">
                <summary>{{ item.q }}</summary>
                <p>{{ item.a }}</p>
              </details>
            }
          </div>

          @if (related().length > 0) {
            <h2>Related guides</h2>
            <div class="grid two" style="margin-top:14px">
              @for (item of related(); track item.slug) {
                <a class="card" [routerLink]="['/guides', item.slug]">
                  <div class="ic">{{ item.icon }}</div>
                  <h3>{{ item.title }}</h3>
                  <p>{{ item.summary }}</p>
                  <div class="meta"><span class="tag">{{ item.category }}</span><span>{{ item.readTime }} min read</span></div>
                </a>
              }
            </div>
          }

          <p style="margin-top:26px;color:var(--dim);font-size:12.5px">
            Last updated <time [attr.datetime]="g.updated">{{ g.updated }}</time> ·
            <a routerLink="/guides" style="color:var(--cyan)">All import guides</a>
          </p>
        </div>
      </section>
    } @else {
      <section class="container pagehead">
        <div class="crumbs"><a routerLink="/">Home</a> / <a routerLink="/guides">Guides</a></div>
        <div class="eyebrow">Guide not found</div>
        <h1>That guide is not available.</h1>
        <p>The article may have moved. Browse the full guide library instead.</p>
        <div class="hero-actions">
          <a class="btn primary" routerLink="/guides">Browse guides</a>
          <a class="btn" routerLink="/validator">Open the validator</a>
        </div>
      </section>
    }
  `,
  styles: [`
    .pagehead { padding:64px 0 10px; }
    .pagehead h1 { font-size:clamp(32px,4.2vw,52px); line-height:1.08; letter-spacing:-1.8px; margin:14px 0 16px; max-width:900px; }
  `]
})
export class GuidePage {
  readonly guide = signal<GuideArticle | null>(null);
  readonly related = signal<GuideArticle[]>([]);

  private readonly route = inject(ActivatedRoute);

  constructor() {
    this.route.paramMap.subscribe(params => {
      const guide = guideBySlug(params.get('slug'));
      this.guide.set(guide ?? null);
      this.related.set(
        guide
          ? guide.related
              .map(slug => GUIDES.find(item => item.slug === slug))
              .filter((item): item is GuideArticle => Boolean(item))
          : [],
      );
    });
  }
}

# ImportGuard — SEO Audit & Action Plan

- **Live site:** https://import-guard.alamgeer-dev.workers.dev/
- **Repo:** https://github.com/Alamgeer-dev/import-guard
- **Stack (from repo):** Angular 21 front end + Hono API, one Cloudflare Worker (`wrangler.toml`), Workers Assets, D1
- **Audit date:** 7 December 2026

This audit is based on the actual code: `seo.service.ts`, `index.html`, `app.routes.ts`, `app.routes.server.ts`, `angular.json`, `worker.js`, `robots.txt`, `sitemap.xml`, `guides.page.ts`, `home.page.ts`.

---

## 1. What is already done well (don't redo)

| Item | Where |
|---|---|
| Per-route `<title>`, meta description, canonical, OG and Twitter tags | `core/seo.service.ts` |
| `robots.txt` (blocks `/login`, `/register`, `/dashboard`, `/api/`) + sitemap link | `public/robots.txt` |
| `sitemap.xml` with all 14 public pages | `public/sitemap.xml` |
| `noindex` via meta tag **and** `X-Robots-Tag` header for private pages | `seo.service.ts`, `worker.js` |
| Real HTTP 404 (with noindex) for unknown URLs | `worker.js` |
| 301 redirects: `*.html` → clean URL, trailing slash removed | `worker.js` |
| JSON-LD `WebSite` + `SoftwareApplication` | `src/index.html` |
| OG image is 1200×630 (correct size), manifest + icons | `public/` |
| Clean keyword URLs, good internal linking, FAQ with real answers | routes, `guides.page.ts` |
| Titles/descriptions are within length limits | `seo.service.ts` |

---

## 2. Problems found (priority order)

### P1 — All routes are set to client-side rendering
`src/app/app.routes.server.ts`:
```ts
{ path: '**', renderMode: RenderMode.Client }
```
Even though `angular.json` has a `prerender` config with `routes.txt`, this setting tells Angular **not** to prerender page content. The raw HTML a crawler downloads is the empty shell from `src/index.html`, which has:
- `<title>ImportGuard</title>` (generic)
- the **homepage canonical** on every URL
- the homepage description and OG tags on every URL

`SeoService` fixes these only after JavaScript runs. Google can render JS, but it does so in a second pass, and other crawlers (Bing, social previews, AI bots) often don't. Conflicting canonicals in raw HTML are risky.

**Fix:** prerender the public pages, keep private ones client-only.
```ts
import { RenderMode, ServerRoute } from '@angular/ssr';

export const serverRoutes: ServerRoute[] = [
  { path: 'dashboard', renderMode: RenderMode.Client },
  { path: 'login',     renderMode: RenderMode.Client },
  { path: 'register',  renderMode: RenderMode.Client },
  { path: '**',        renderMode: RenderMode.Prerender },
];
```
Then run `npm run build` and confirm `dist/ImportGuard.Web/browser/tools/index.html` etc. exist and contain the page text.

**How to verify (takes 30 seconds):** open the live page, press `Ctrl+U` (View Source) and look for the H1 text and the correct `<title>` / canonical. If you only see `<app-root></app-root>` and `<title>ImportGuard</title>`, it is not prerendered.

> Prerendered routes also mean you must keep `src/routes.txt` in sync with new pages (see P3).

### P2 — `Cache-Control: no-store` on every HTML page
In `worker.js`, `withStatus()` sets `cache-control: no-store` for all page responses. That disables browser, edge and back/forward caching, so every visit hits the Worker. This hurts speed (a ranking factor) and wastes Worker requests.

**Fix:** only use `no-store` for private pages and 404s. For public pages:
```js
headers.set('cache-control', 'public, max-age=0, s-maxage=3600, must-revalidate');
```
Hashed JS/CSS from Angular (`outputHashing: all`) should be `public, max-age=31536000, immutable` — check that Workers Assets is serving them that way.

### P3 — Guides are only cards, not real articles
`guides.page.ts` shows 6 cards ("7 min read", "5 min read") that all link to **tool pages**, not to articles. There are no individual guide URLs, so you have nothing to rank for the long-tail searches people actually use ("shopify invalid variant error", "fix mojibake in csv"). The "min read" labels also promise content that doesn't exist.

**Fix:** create real pages, e.g.
- `/guides/shopify-invalid-variant-error`
- `/guides/five-csv-errors-that-break-imports`
- `/guides/fix-mixed-date-formats-csv`
- `/guides/fix-cafe-mojibake-csv-encoding`
- `/guides/migrate-products-between-platforms`
- `/guides/hubspot-contact-import-checklist`

For each new page, add all of these (otherwise it won't be indexed properly):
1. a route in `app.routes.ts`
2. an entry in `PAGES` inside `seo.service.ts`
3. the path in `src/routes.txt` (prerender list)
4. the path in `APP_ROUTES` in `worker.js` (otherwise it returns 404!)
5. a `<url>` in `public/sitemap.xml`

Better long-term: make one `GuidePage` component that reads from a data array, so this is one edit per article.

### P4 — Structured data is the same on every page
`index.html` has one static JSON-LD block (homepage URL) that ships on every route. Missing:
- **`FAQPage`** on `/guides` (you already have 5 good Q&As in `#faq`)
- **`BreadcrumbList`** on inner pages (you already render breadcrumbs: "Home / Guides")
- Per-tool `SoftwareApplication`/`WebApplication` with the right `url`
- `Article` on guide pages
- `Organization` (name, url, logo) for the brand

**Fix:** add a `setJsonLd()` method to `SeoService` that inserts/replaces a `<script type="application/ld+json" id="page-jsonld">` on each navigation, and move the homepage-only block out of `index.html`. Example for the FAQ:
```json
{
  "@context": "https://schema.org",
  "@type": "FAQPage",
  "mainEntity": [
    {
      "@type": "Question",
      "name": "Do you store my data?",
      "acceptedAnswer": {
        "@type": "Answer",
        "text": "Bulk job files are stored temporarily and removed after 24 hours. The single-file endpoints do not persist anything."
      }
    }
  ]
}
```
Validate with Google's Rich Results Test.

### P5 — Inconsistent privacy claims (trust / E-E-A-T)
Three places disagree:
- `home.page.ts` line 21: "✓ Small files stay in your browser"
- `home.page.ts` line 170: "Small files are processed by the API in one request."
- `guides.page.ts` FAQ: single-file tools **send the file text to the ImportGuard API**; bulk files are stored up to 24 hours.
- Root `README.md`: "All processing happens in the browser; no file contents are uploaded." (describes the old static build)

A data-handling tool must be exact about this. Pick the true statement and use it everywhere, e.g. *"Files are sent to our API over HTTPS for validation. Single-file checks are not stored. Bulk files are deleted after 24 hours."* Also update the root README.

### P6 — Homepage demo numbers don't add up
`home.page.ts` lines 58–60: **18,420** "Need correction", **1,280** "Valid rows", **300** "Errors". Valid + errors ≠ total, and "need correction" can't exceed the total. Visitors and reviewers notice. Use a consistent example, e.g. 1,800 total rows → 1,500 valid, 300 need correction, with the error breakdown summing to the correct number.

### P6b — Weaker titles on three pages
| Page | Current | Suggested |
|---|---|---|
| `/data-type-checker` | Data Type Checker — ImportGuard | CSV Data Type Checker — Fix Mixed Dates & Numbers |
| `/encoding-repair` | Encoding & Formatting Repair — ImportGuard | Fix CSV Encoding — Repair Mojibake & BOM Online |
| `/pricing` | Pricing — ImportGuard | ImportGuard Pricing — Free & Pro CSV Validation |

Keep titles ≤ 60 characters.

### P7 — Domain is `*.workers.dev`
It's indexable, but it carries no brand authority and you don't control it. Buy a custom domain (e.g. `importguard.app`), attach it in Cloudflare (Worker → Settings → Domains & Routes) and 301 the old host.

**Every place that hard-codes the old host** (change all of them):
1. `src/app/core/seo.service.ts` → `SITE_URL`
2. `src/index.html` → canonical, `og:url`, `og:image`, `twitter:image`, JSON-LD URLs
3. `public/robots.txt` → `Sitemap:` line
4. `public/sitemap.xml` → every `<loc>`
5. `angular.json` → `security.allowedHosts`
6. `wrangler.toml` (root and `fullstack/backend/`) → add `routes`/custom domain, optionally set `workers_dev = false` once migrated
7. README links

### P8 — Smaller items
- **Tool pages share one template** (`validator.page.ts`): good checks/results sections, but each platform page needs unique supporting copy (common errors for that platform, a sample error row, 3–5 FAQs). Aim for 400–600 words of unique text per platform page so they aren't treated as near-duplicates.
- **Sitemap `lastmod` is static** (`2026-12-04`). Generate it at build time or update it when a page changes.
- **Single OG image** for every page. Make unique 1200×630 images for the homepage, Shopify validator and guides at least.
- **Google Fonts** are loaded from `fonts.googleapis.com` (render-blocking CSS). Self-host the 3 font families or reduce weights to improve LCP.
- **Excel claim:** the homepage card says "CSV · XLSX (static)", but the FAQ says only CSV/TSV/TXT is accepted. Remove "XLSX" or support it.
- **Footer** text "Full-stack build" and the eyebrow "Full-stack, private by default" are developer talk. Replace with a user benefit, e.g. "Private by default."
- **Unused legacy files:** root-level `*.html` files (old static site) are no longer served (they redirect). Keep them out of the repo or move them to a folder so Google/GitHub visitors aren't confused.

---

## 3. Keyword map

| Page | Primary keyword | Secondary |
|---|---|---|
| `/` | csv import validator | fix csv import errors, csv checker online |
| `/validator` | csv validator online | validate csv file, csv error checker |
| `/shopify-csv-validator` | shopify csv validator | shopify product csv errors, shopify invalid variant |
| `/woocommerce-csv-validator` | woocommerce csv validator | woocommerce product import csv error |
| `/hubspot-csv-validator` | hubspot csv import errors | hubspot contact import csv format |
| `/salesforce-csv-validator` | salesforce csv import validator | salesforce lead import csv errors |
| `/magento-csv-validator` | magento csv import validator | magento product import csv |
| `/column-mapper` | csv column mapping tool | map csv columns to shopify template |
| `/data-type-checker` | csv data type checker | mixed date formats csv, numbers stored as text |
| `/encoding-repair` | fix csv encoding | csv mojibake fix, remove BOM from csv |

**Long-tail (for guides):** why won't my csv import into shopify · shopify invalid variant csv · find duplicate skus in csv · fix weird characters in csv (Ã©, â€™) · csv dates in different formats · utf-8 vs utf-8 bom · shopify csv required columns · hubspot contact import errors

---

## 4. Guide article plan

Each article: problem → why it happens → manual fix → fast fix with the tool → FAQ → link to the matching tool.

1. Why Shopify says "invalid variant" (exists as a card — write it)
2. The five CSV errors that break every import (card — write it)
3. How to fix mixed date formats in a CSV (card — write it)
4. Why "Café" became "CafÃ©" (card — write it)
5. Migrating from one platform to another (card — write it)
6. HubSpot contact import checklist (card — write it)
7. Shopify product CSV: required columns explained
8. How to find and remove duplicate SKUs in a CSV
9. UTF-8 vs UTF-8 with BOM: which one to use
10. WooCommerce product import errors and fixes
11. Salesforce lead import CSV checklist
12. Magento product import CSV: required attributes

Publish 2–4 per month.

---

## 5. Off-page and setup

1. **Google Search Console:** add the property → verify (HTML tag or DNS on custom domain) → submit `sitemap.xml` → use URL Inspection → "Test live URL" on `/`, `/shopify-csv-validator`, `/guides` and check the **rendered HTML** shows full content.
2. **Bing Webmaster Tools:** import from Search Console.
3. **Analytics:** Cloudflare Web Analytics (free, no cookies).
4. **GitHub repo:** add a repo description, website URL, and topics (`csv`, `csv-validator`, `shopify`, `data-cleaning`, `cloudflare-workers`, `angular`). Rewrite the README top section for users (what it does + live link) — a GitHub backlink to the site helps discovery.
5. **Launch/directories:** Product Hunt, AlternativeTo, SaaSHub, BetaList, Indie Hackers, "Show HN".
6. **Communities (answer real questions, link only when relevant):** r/shopify, r/woocommerce, r/hubspot, r/salesforce, Shopify Community, HubSpot Community, Stack Overflow.
7. **Link magnets:** a downloadable Shopify product CSV template and a "CSV import checklist" PDF.

---

## 6. 30-day action plan

**Week 1 — fix what blocks indexing**
- [ ] Switch public routes to `RenderMode.Prerender` (P1) and verify with View Source
- [ ] Fix `cache-control` for public pages (P2)
- [ ] Fix privacy wording + demo numbers (P5, P6)
- [ ] Register Search Console + Bing, submit sitemap

**Week 2 — structured data and titles**
- [ ] Add per-page JSON-LD: FAQPage, BreadcrumbList, per-tool SoftwareApplication (P4)
- [ ] Update the three weak titles (P6b)
- [ ] Unique supporting copy + FAQs for each platform page (P8)

**Week 3 — content**
- [ ] Build the guide-article route + component (P3)
- [ ] Publish guides #1–#4
- [ ] Add each new URL to `routes.txt`, `APP_ROUTES`, `sitemap.xml`, `PAGES`

**Week 4 — domain and promotion**
- [ ] Buy custom domain, migrate with 301 (P7 checklist)
- [ ] Unique OG images, self-host fonts
- [ ] Submit to Product Hunt / AlternativeTo / SaaSHub, post in 2–3 communities
- [ ] Run Lighthouse + PageSpeed and fix LCP/CLS

---

## 7. KPIs

| Metric | Tool | 3-month goal |
|---|---|---|
| Indexed pages | Search Console | All 14 public pages (+ guides) indexed |
| Impressions / clicks | Search Console | Steady monthly growth |
| Position for "shopify csv validator" | Search Console | Top 20 → top 10 |
| Core Web Vitals | PageSpeed / Search Console | LCP < 2.5 s, CLS < 0.1, INP < 200 ms |
| Tool usage | Cloudflare Analytics | Growing weekly |
| Referring domains | Ahrefs Webmaster Tools (free) | 20+ quality domains |

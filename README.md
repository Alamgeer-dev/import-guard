# ImportGuard — Data Import Intelligence

**Live site:** https://import-guard.alamgeer-dev.workers.dev/

ImportGuard is a CSV validation and repair toolkit for people who move data between systems. Upload a spreadsheet, choose the destination, and get a row-by-row diagnosis of missing fields, invalid prices, duplicate SKUs, mixed dates and encoding problems — plus a corrected CSV.

- **Destination profiles:** Shopify, WooCommerce, HubSpot, Salesforce, Magento and a generic CSV profile.
- **Repair tools:** column mapping, data-type profiling, encoding/mojibake repair.
- **Guides:** practical articles for the CSV errors people search for most.
- **Bulk jobs:** accounts, JWT auth, queued validation and downloadable reports.

## Privacy

Single-file tools send the file text to the ImportGuard API over HTTPS for validation and return the result immediately; the request is not stored. Bulk job files are stored temporarily and deleted automatically after 24 hours. No file contents are sent to a third party, and there are no third-party analytics or advertising pixels.

## The full-stack app

The production app lives in [`fullstack/`](fullstack/). It uses Angular 21 on the front end and a Hono.js API on the back end. Both deploy together as **one Cloudflare Worker**: Workers Assets serve the Angular build, `/api/*` serves the Hono routes, and D1 stores accounts, jobs and temporary files (R2 is optional).

```powershell
# from the repository root
npm --prefix fullstack/ImportGuard.Web install
npm --prefix fullstack/ImportGuard.Web run start

# local API (separate terminal)
npm --prefix fullstack/backend install
npm --prefix fullstack/backend run dev
```

Deploy:

```powershell
npx wrangler d1 migrations apply importguard --remote
npx wrangler secret put JWT_SECRET
npx wrangler deploy   # wrangler.toml runs the Angular build automatically
```

See [`fullstack/README.md`](fullstack/README.md) for the full Cloudflare deployment steps, local development and the API surface.

## SEO and prerendering

Public pages are prerendered at build time so crawlers receive the correct title, canonical, description, structured data and page content in the initial HTML. Account pages (`/login`, `/register`, `/dashboard`) stay client-only and are marked `noindex`.

- Routes to prerender: [`fullstack/ImportGuard.Web/src/routes.txt`](fullstack/ImportGuard.Web/src/routes.txt)
- Per-page metadata and JSON-LD: [`fullstack/ImportGuard.Web/src/app/core/seo.service.ts`](fullstack/ImportGuard.Web/src/app/core/seo.service.ts)
- Guide articles: [`fullstack/ImportGuard.Web/src/app/core/guides.ts`](fullstack/ImportGuard.Web/src/app/core/guides.ts)
- Sitemap: [`fullstack/ImportGuard.Web/public/sitemap.xml`](fullstack/ImportGuard.Web/public/sitemap.xml)

When you add a public page or guide, update the route, `routes.txt`, `PAGES` (or `GUIDES`), the Worker's `APP_ROUTES` in `fullstack/backend/src/worker.js`, and the sitemap.

## Legacy static prototype

The root-level `*.html`, `css/` and `js/` files are the original static prototype. They are not served by the full-stack Worker; clean URLs are prerendered by the Angular app. They are kept for reference.

## Planned (from the research document)

- PDF reports and premium platform templates
- Spreadsheet Health Report (SheetRescue direction)
- Schema comparison / migration readiness (MigrationPilot direction)

# ImportGuard — Data Import Intelligence

A working, privacy-first website for validating and repairing CSV/Excel files before importing them into business systems. Built from the `Data_Cleaning___Migration_Toolkit.md` research document (final direction: **ImportGuard**, the universal data import and validation platform).

## Run it

Open `index.html` directly, or serve the folder over localhost:

```bash
cd "D:\GAG Project\ImportGuard"
python -m http.server 8080
# then visit http://localhost:8080
```

CSV/TSV/TXT tools work fully offline. XLSX support loads SheetJS from a CDN, so it needs an internet connection.

## Pages

| Page | Purpose |
| --- | --- |
| `index.html` | Home — positioning, flagship tools, platform validators, CTA |
| `tools.html` | Tool directory and roadmap |
| `validator.html` | Universal CSV import validator |
| `shopify-csv-validator.html` | Shopify product profile |
| `woocommerce-csv-validator.html` | WooCommerce product profile |
| `hubspot-csv-validator.html` | HubSpot contacts profile |
| `salesforce-csv-validator.html` | Salesforce leads/contacts profile |
| `magento-csv-validator.html` | Magento product profile |
| `column-mapper.html` | Source → destination column mapping with preview |
| `data-type-checker.html` | Column profiling, mixed types, dates, numbers-as-text |
| `encoding-repair.html` | Mojibake, BOM, whitespace and line-ending repair |
| `guides.html` | SEO guides and FAQ |
| `pricing.html` | Free / planned Pro / Business + API |
| `about.html` | Privacy, direction and contact |

## Files

- `css/style.css` — shared design system (dark SaaS UI, responsive)
- `js/csv-engine.js` — CSV parser, destination profiles, diagnostics, repair, export
- `js/site.js` — header/footer injection and the four interactive tool components

## What works

- Drag-and-drop or file picker, plus sample data for every tool
- Quoted CSV fields, escaped quotes, delimiters `, ; \t |`, CRLF/LF
- Required-field, email, URL, price, quantity, duplicate-ID, date and encoding checks
- Severity-tagged issue table, filters, readiness score, corrected CSV + report download
- Automatic column mapping suggestions with editable dropdowns and live preview
- Column type inference with auto-fix export
- Live before/after encoding repair with individual fix toggles

All processing happens in the browser; no file contents are uploaded.

## Full-stack version

A full-stack build with accounts, JWT auth, bulk jobs and downloads lives in [`fullstack/`](fullstack/). It uses Angular 21 on the front end and a Hono.js API on the back end. Both deploy together as **one Cloudflare Worker**: Workers Assets serve the Angular build, `/api/*` serves the Hono routes, and D1 stores accounts, jobs and temporary files (R2 is optional).

```powershell
npx wrangler d1 migrations apply importguard --remote
npx wrangler secret put JWT_SECRET
npm run deploy   # wrangler deploy, which runs the build from wrangler.toml
```

See [`fullstack/README.md`](fullstack/README.md) for the full Cloudflare deployment steps, local development, and the API surface.

## Planned (from the research document)

- PDF reports, platform-specific premium templates
- Spreadsheet Health Report (SheetRescue direction)
- Schema comparison / migration readiness (MigrationPilot direction)

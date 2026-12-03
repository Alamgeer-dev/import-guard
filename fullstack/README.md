# ImportGuard — Full Stack (Angular + Hono.js)

A full-stack version of the ImportGuard data import and validation toolkit.

- **Frontend:** Angular 21 (standalone components, signals, client-rendered routes)
- **Backend:** Hono.js — one route module that runs on Node, Vercel Functions and Cloudflare Workers
- **Local data:** SQLite via Node's built-in `node:sqlite` + files under `backend/App_Data`
- **Vercel data:** Postgres (`DATABASE_URL`/`POSTGRES_URL`) + Vercel Blob (`BLOB_READ_WRITE_TOKEN`)
- **Cloudflare data:** D1 (`DB` binding) for records and temporary job files; R2 (`BUCKET`) optional
- **Auth:** JWT bearer tokens; passwords hashed with PBKDF2-SHA256 through Web Crypto
- **Bulk jobs:** queued work runs in the background (`waitUntil` on serverless platforms)

The original static site lives in the repo root (`ImportGuard/`) and remains usable offline.

## Layout

```
fullstack/
  api/index.js             Vercel function entry (reached via the /api/(.*) rewrite)
  vercel.json              Vercel build/output + routing config for the fullstack/ root
  package.json             Vercel function dependencies
  backend/
    src/
      app.js               Hono routes, injected with db + storage adapters
      process.js           background job processing + retention cleanup
      auth.js              Web Crypto PBKDF2 passwords, JWT sign/verify, auth middleware
      engine.js            CSV parser, profiles, diagnostics, mapper, type checker, encoding repair
      index.js             local Node entry (SQLite + filesystem)
      vercel-app.js        Vercel entry (Postgres + Vercel Blob)
      worker.js            Cloudflare Workers entry (D1, optional R2)
      db/                  sqlite.js, postgres.js, d1.js
      storage/             fs.js, blob.js, r2.js, d1.js
    migrations/0001_init.sql   D1 schema
    wrangler.toml          Cloudflare Worker config (D1 required, R2 optional)
    scripts/smoke.mjs      end-to-end API test
  ImportGuard.Web/         Angular app
  scripts/
    start-dev.ps1          opens the API and Angular dev server in two windows
    smoke-test.ps1         wrapper around backend/scripts/smoke.mjs
```

## Prerequisites

- Node.js 22.13+ (verified with 25.9; use 22 or 24 LTS for production)
- npm 10+

## Run locally

```powershell
cd backend
npm install
npm start
```

```powershell
cd ImportGuard.Web
npm install --legacy-peer-deps
npm start
```

Open `http://localhost:4200`. The Angular app calls `http://localhost:5080` automatically.
The API detects localhost and allows CORS from any origin.

Useful environment variables (all optional locally):

| Variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | `5080` | API port |
| `DB_PATH` | `backend/App_Data/importguard.db` | SQLite file location |
| `JWT_SECRET` | dev-only fallback | **Set this before any deployment** |
| `JWT_EXPIRY_DAYS` | `7` | Token lifetime |
| `FREE_MAX_FILES` / `FREE_MAX_BYTES` | `5` / `5,000,000` | Free plan bulk limits |
| `PRO_MAX_FILES` / `PRO_MAX_BYTES` | `50` / `50,000,000` | Pro plan bulk limits |
| `ANON_TEXT_LIMIT` | `1,000,000` | Max bytes for anonymous single-file text endpoints |
| `RETENTION_HOURS` | `24` | How long generated files are kept |

Production frontend build (writes `public/config.js`, builds, emits `index.html`):

```powershell
cd ImportGuard.Web
npm run build:deploy
```

Set `IG_API_BASE` to the API origin when the API is on a different host (for example,
Cloudflare Pages calling a Workers API). Leave it empty for same-origin deployments such
as Vercel, where the API is served from `/api`.

## Deploy to Vercel

The repository root contains `vercel.json`, `package.json` and `api/index.js`, so an
existing Vercel project whose **Root Directory is the repository root** builds the new
full-stack app automatically. A project rooted at `fullstack/` also works and uses
`fullstack/vercel.json` instead.

> **Routing note:** on non-Next.js Vercel projects a filesystem catch-all
> (`api/[...route].js`) only matches one path segment. Both `vercel.json` files therefore
> rewrite `/api/(.*)` to the fixed `api/index` function *before* the SPA fallback, and Hono
> handles the nested routes internally. Keep that rewrite first if you edit the config.

1. In the Vercel project, open **Storage → Create Database → Postgres** (Neon) and connect
   it. This provides `DATABASE_URL` (or `POSTGRES_URL`).
2. **Storage → Create → Blob** and connect it. This provides `BLOB_READ_WRITE_TOKEN`.
3. **Settings → Environment Variables** add `JWT_SECRET` (a long random string) and redeploy
   so it is available to the function. Optionally add the limits from the table above.
4. Redeploy. The build runs `npm run build:deploy` and serves the Angular SPA from
   `fullstack/ImportGuard.Web/dist/ImportGuard.Web/browser`; `/api/*` is handled by the
   Hono function in `api/index.js`.

**Expected state before Postgres is connected:** the site and the anonymous tools
(`/api/tools/validate`, `map`, `types`, `encoding`, `profiles`, `templates`) work, while
`/api/auth/*` returns **503** with `"The database is not configured for this deployment."`
Connecting Postgres + Blob and redeploying enables register/login, the dashboard and bulk
job downloads.

The Vercel deployment uses the same-origin `/api` path, so no frontend URL configuration
is needed.

## Deploy to Cloudflare

Two projects: a **Worker** for the API and a **Pages** project for the frontend. The frontend
calls the Worker cross-origin with Bearer tokens, so no cookies or CORS allowlist is needed
(the API reflects any origin).

### 1. Worker (Hono API, D1)

The fastest path is one CLI deploy from a machine that is logged in to Cloudflare.
**No R2 bucket or credit card is required** — temporary job files are stored in D1 by
default (R2 is optional, see below):

```powershell
cd fullstack/backend
npm install
npx wrangler login

npx wrangler d1 create importguard
# This repo already has a database_id in wrangler.toml; if you create your own
# database, replace it with the printed ID.

npx wrangler d1 migrations apply importguard --remote
npx wrangler secret put JWT_SECRET
npx wrangler deploy
```

Note the deployed URL, for example `https://importguard-api.<subdomain>.workers.dev`.

For **GitHub auto-deploy** (Workers Builds): Cloudflare Dashboard → **Workers & Pages →
Create → Connect to Git**, choose the repository, set the root directory to
`fullstack/backend`, build command `npm install`, deploy command `npx wrangler deploy`.
Before the first build, make sure `fullstack/backend/wrangler.toml` points at your D1
database (`database_id`) and commit it — Workers Builds runs `wrangler deploy`, which
rejects a placeholder or a missing database. Add the D1 (`DB`) binding and the
`JWT_SECRET` secret in the Worker settings (R2 is not required), then run the remote D1
migration once (`npx wrangler d1 migrations apply importguard --remote`).

### File storage: D1 by default, R2 optional

Bulk job files are kept in the `file_blobs` / `file_chunks` D1 tables and deleted after
`RETENTION_HOURS`. D1 caps a single BLOB/row at 2 MB, so files are split into 1.5 MB
chunks. This is plenty for the Free plan (5 files / 5 MB per job) and works without a card.

If you later enable billing and want R2 instead, create the bucket and uncomment the
`[[r2_buckets]]` block in `wrangler.toml`; the Worker automatically uses R2 when a
`BUCKET` binding is present:

```powershell
npx wrangler r2 bucket create importguard-files
```

> Large bulk jobs (up to 50 MB) can exceed the Workers **free-plan** request/CPU limits.
> Use the Pro plan for heavy bulk uploads; the tools and modest jobs work on the free plan.

### 2. Pages (Angular frontend)

Cloudflare Dashboard → **Workers & Pages → Create → Pages → Connect to Git**:

- Root directory: `fullstack/ImportGuard.Web`
- Build command: `npm install --legacy-peer-deps && npm run build:deploy`
- Output directory: `dist/ImportGuard.Web/browser`
- Environment variables:
  - `IG_API_BASE` = the Worker URL from step 1
  - `NODE_VERSION` = `22`

`public/_redirects` already contains the SPA fallback. If the Worker URL changes, update
`IG_API_BASE` and redeploy Pages (the value is baked into `config.js` at build time).

## Helper scripts

```powershell
# Terminal 1 — opens the API and Angular dev server in two windows
.\scripts\start-dev.ps1

# Terminal 2 — register, validate, map, types, encoding, bulk job + downloads
.\scripts\smoke-test.ps1
```

`smoke-test.ps1` starts the API itself if none is running, runs every endpoint against real
sample data, and stops the API afterwards. Point it at another deployment with
`$env:API_BASE`.

```powershell
cd backend
npm run smoke
```

## API surface

| Method | Route | Purpose |
| --- | --- | --- |
| GET | `/` | Health check (includes db + storage driver names) |
| POST | `/api/auth/register` | Create account, returns JWT |
| POST | `/api/auth/login` | Sign in, returns JWT |
| GET | `/api/auth/me` | Current user (authorized) |
| GET | `/api/tools/profiles` | Destination profiles and required fields |
| GET | `/api/tools/templates` | Column mapping templates |
| POST | `/api/tools/validate` | Validate CSV text for a platform |
| POST | `/api/tools/map` | Suggest/apply a column mapping |
| POST | `/api/tools/types` | Column type profile + normalised CSV |
| POST | `/api/tools/encoding` | Encoding/whitespace repair |
| POST | `/api/jobs` | Create a bulk job (multipart files) |
| GET | `/api/jobs` | List the current user's jobs |
| GET | `/api/jobs/{id}` | Job detail |
| GET | `/api/jobs/{id}/download/{fileId}?kind=corrected\|report` | Download results |

Anonymous validation is capped by `ANON_TEXT_LIMIT` (1 MB). Bulk limits are enforced per
plan (`Free` / `Pro`).

## Security notes

- Set `JWT_SECRET` before any public deployment.
- Billing and email verification are intentionally out of scope.
- The static site processes files in the browser; the full-stack build sends single-file
  text to the API and stores bulk files temporarily.
- Generated files are removed after `RETENTION_HOURS`.
- Vercel Blob URLs use random suffixes so they cannot be guessed; links are deleted during
  cleanup.

## Verified flows

- All 14 public pages, plus register/login and the authenticated dashboard, render with no
  console errors.
- Validator diagnoses required fields, invalid prices, duplicate SKUs, mixed dates and
  encoding issues, and returns a corrected CSV.
- Column mapper suggests mappings, updates the preview when a field changes, and exports
  the mapped file.
- Type checker profiles columns and exports a normalised CSV.
- Encoding repair fixes mojibake (`CafÃ©` → `Café`), BOMs, and whitespace inside quoted cells.
- Register/login issues a JWT; bulk job creation queues files, the worker writes
  corrected/report CSV, and downloads use the bearer token.
- The full smoke test passes against the local Node API and against a Cloudflare Worker
  running on local D1 with D1-backed file storage (`wrangler dev`), and with R2 when a
  bucket binding is present.

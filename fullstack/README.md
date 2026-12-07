# ImportGuard — Full Stack (Angular + Hono.js on Cloudflare)

A full-stack version of the ImportGuard data import and validation toolkit.
Both halves deploy together as **one Cloudflare Worker**:

- **Frontend:** Angular 21 (standalone components, signals) built into
  `ImportGuard.Web/dist/ImportGuard.Web/browser` and uploaded as Workers Assets.
- **Backend:** Hono.js routes served by the same Worker under `/api`, `/api/*`.
- **Database:** Cloudflare D1 (`DB` binding).
- **File storage:** D1-backed temporary file storage by default, so no R2 bucket
  or credit card is required. R2 (`BUCKET` binding) is optional.
- **Auth:** JWT bearer tokens; passwords hashed with PBKDF2-SHA256 through Web Crypto.
- **Bulk jobs:** queued work runs in the background with `ctx.waitUntil()`.

There is no Vercel, Pages, Postgres or Vercel Blob deployment path in this
repository. The old static marketing site in the repository root remains usable
offline, but production uses the Angular app served by the Worker.

## Layout

```
wrangler.toml                 Canonical single-Worker config (root)
package.json                  Build/deploy scripts; installs the Angular app
fullstack/
  backend/
    src/
      app.js                  Hono routes injected with db + storage adapters
      process.js              background job processing + retention cleanup
      auth.js                 Web Crypto PBKDF2 passwords, JWT sign/verify
      engine.js               CSV parser, profiles, diagnostics, mapper, repair
      index.js                local Node entry (SQLite + filesystem)
      worker.js               Cloudflare Worker entry (Assets + Hono API)
      db/                     sqlite.js (local), d1.js (production)
      storage/                fs.js (local), d1.js, r2.js (optional)
    migrations/               D1 schema migrations
    wrangler.toml             Same Worker config for deploys from backend/
    scripts/smoke.mjs         end-to-end API test
  ImportGuard.Web/            Angular app
  scripts/
    start-dev.ps1             opens the API and Angular dev server
    smoke-test.ps1            wrapper around backend/scripts/smoke.mjs
```

## Prerequisites

- Node.js 22.13+ (use 22 or 24 LTS for production)
- npm 10+
- A Cloudflare account with Wrangler access for deployment

## Run locally

Terminal 1 — Hono API on SQLite:

```powershell
npm --prefix fullstack/backend install
npm --prefix fullstack/backend start
```

Terminal 2 — Angular dev server:

```powershell
npm --prefix fullstack/ImportGuard.Web install --legacy-peer-deps
npm --prefix fullstack/ImportGuard.Web start
```

Open `http://localhost:4200`. The Angular dev server proxies `/api` to
`http://localhost:5080` (see `proxy.conf.json`), so local development uses the
same same-origin API paths as the deployed Worker.

Useful local environment variables:

| Variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | `5080` | Local API port |
| `DB_PATH` | `backend/App_Data/importguard.db` | Local SQLite file |
| `JWT_SECRET` | dev-only fallback | **Set this before any deployment** |
| `GOOGLE_CLIENT_ID` | empty | Optional Google OAuth Web Client ID; hides the Google button when empty |
| `JWT_EXPIRY_DAYS` | `7` | Token lifetime |
| `FREE_MAX_FILES` / `FREE_MAX_BYTES` | `5` / `5,000,000` | Free plan bulk limits |
| `PRO_MAX_FILES` / `PRO_MAX_BYTES` | `50` / `50,000,000` | Pro plan bulk limits |
| `ANON_TEXT_LIMIT` | `1,000,000` | Max bytes for anonymous text endpoints |
| `RETENTION_HOURS` | `24` | How long generated files are kept |
| `ANALYTICS_RETENTION_DAYS` | `180` | How long first-party page analytics are kept |
| `ADMIN_EMAILS` | empty (admin disabled) | Comma-separated account emails allowed to open `/admin` and call admin API routes |

### Run the production build locally with Wrangler

```powershell
npm run build
npx wrangler d1 migrations apply importguard --local
npx wrangler dev
```

`wrangler dev` serves the Angular build and the API together on the same origin,
using a local D1 database. This is the closest local match to production.

## Deploy to Cloudflare

### 1. Create the D1 database

```powershell
npx wrangler login
npx wrangler d1 create importguard
```

Copy the printed `database_id` into **both** `wrangler.toml` files
(`wrangler.toml` and `fullstack/backend/wrangler.toml`). The repository already
contains an ID; replace it if you created a new database.

Apply the schema once:

```powershell
npx wrangler d1 migrations apply importguard --remote
```

### 2. Set the JWT secret

```powershell
npx wrangler secret put JWT_SECRET
```

Optionally set the plan/retention values from the table above as Worker
variables in `wrangler.toml` or the Cloudflare dashboard.

To enable the private admin console, set your account email as the admin
allowlist:

```powershell
npx wrangler secret put ADMIN_EMAILS
# enter one or more comma-separated emails, e.g. you@example.com
```

The allowlist is enforced by the API, not just the UI. Every `/api/admin/*`
request is checked server-side, and an empty allowlist disables the admin
routes entirely. The `/admin` page is `noindex`, excluded from the sitemap and
only linked in the navigation for allowlisted accounts. For local Node
development, set `ADMIN_EMAILS` in the shell environment; for `wrangler dev`,
add it to `.dev.vars`.

An allowlisted email must still exist as a normal account: register/sign in with
that address first. The console is organised into six sections:

| Section | What it does |
| --- | --- |
| Overview | KPI cards, 14-day traffic chart, runtime status, job outcomes, newest users/jobs, recent admin actions |
| Analytics | 7/30/90-day views and visitors, top pages, referrers, countries, devices, browsers, tool usage, signup/job funnel |
| Users | Search accounts, switch Free/Pro, suspend or re-enable access, delete an account with its jobs and files |
| Jobs | Filter by status, inspect rows/errors/warnings, retry a job, delete a job with its temporary files |
| Site settings | Announcement banner (info/success/warning) and maintenance notice shown on the public site, plan limits, storage cleanup |
| Audit log | Every plan change, suspension, deletion, retry, cleanup and settings update with the acting admin email |

Suspensions are enforced on every authenticated job route, so an already issued
token stops working immediately. Admins cannot suspend or delete their own
account, and admin accounts cannot be deleted from the console.

### First-party analytics

Traffic is measured without third-party scripts or cookies. The browser posts
the current path and the external referrer to `/api/analytics/pageview`; the
Worker ignores bots, assets, `/api` and `/admin`, derives the country, device
and browser from the request, and stores a daily salted hash of IP + user agent
instead of the address itself. The hash rotates every day, so it can count
unique visitors but not follow anyone across days or sites. Records are deleted
after `ANALYTICS_RETENTION_DAYS`.

A daily cron trigger (`[triggers]` in `wrangler.toml`) runs the retention sweep
in production: expired job files are deleted and analytics/audit rows older than
the retention window are trimmed. The Node dev server also runs it hourly, and
the console can trigger it manually from **Site settings → Storage cleanup**.

Migration `0003_admin_console.sql` adds `page_views`, `tool_events`,
`user_flags`, `site_settings` and `admin_audit`. Apply it with the command above;
`ensureSchema` also creates the tables on a fresh database. (It is numbered
`0003` because `0002_file_blobs.sql` was already applied to production.)

### 3. Optional: enable Sign in with Google

Google sign-in uses Google Identity Services and is disabled until a Web OAuth
client ID is configured. The client ID is public, so it can be a normal Worker
variable (no client secret is needed for the ID-token flow).

1. In **Google Cloud Console → APIs & Services → Credentials**, create an
   **OAuth client ID → Web application**.
2. Add the JavaScript origins for every environment:
   - `https://import-guard.alamgeer-dev.workers.dev`
   - `http://localhost:4200` (Angular dev server)
   - `http://127.0.0.1:8787` (local Worker)
3. Set the client ID as a Worker variable:

   ```powershell
   npx wrangler secret put GOOGLE_CLIENT_ID
   ```

   For local Node development, copy `fullstack/backend/.dev.vars.example` to
   `fullstack/backend/.dev.vars` and fill in `GOOGLE_CLIENT_ID`. For local
   Wrangler development, put the same value in `.dev.vars` where Wrangler runs.

The auth page asks `GET /api/auth/google/config`; when the ID is present it
renders Google's button above the email form. The Worker verifies the returned
ID token against Google's JWKS before issuing the normal ImportGuard JWT. If the
variable is empty, the button stays hidden and email/password auth is unchanged.

### 4. Build and deploy

From the repository root:

```powershell
npm run deploy
```

`npm run deploy` runs `wrangler deploy`. Wrangler then executes the `[build]`
command from `wrangler.toml` (`npm run build`), which installs the Angular
dependencies, prerenders the public routes into
`dist/ImportGuard.Web/browser`, writes the client-side shell for guarded routes,
and finally uploads the Worker, assets and D1 binding together.

You can also call `npx wrangler deploy` directly: the same `[build]` step runs
first, so the assets directory always exists.

The Worker serves:

- prerendered HTML for public Angular routes such as `/` and `/validator`
- the client-side shell for `/dashboard` and unknown routes, with a real 404 status
- `/api` and `/api/*` from Hono
- `robots.txt`, `sitemap.xml`, the web manifest, social preview image and hashed JS/CSS assets

### GitHub auto-deploy (Workers Builds)

Cloudflare Dashboard → **Workers & Pages → Create → Connect to Git**:

- Root directory: repository root
- Build command: `npm run build` (optional — `wrangler.toml` already contains a
  `[build]` command, so `npx wrangler deploy` builds the Angular app even if
  this field is empty)
- Deploy command: `npx wrangler deploy`
- Environment: `NODE_VERSION=22`
- Add the `JWT_SECRET` secret and the D1 `DB` binding in the Worker settings

The root `wrangler.toml` declares the `[build]` command, the `[assets]`
directory, `not_found_handling = "none"`, `html_handling = "none"`, the `ASSETS`
binding and the D1 binding. The Worker resolves prerendered routes itself, so
unknown paths get a proper 404 response instead of a soft 200. If the dashboard
also runs `npm run build`, the app is simply built twice.

### File storage: D1 by default, R2 optional

Bulk job files are kept in the `file_blobs` / `file_chunks` D1 tables and deleted
after `RETENTION_HOURS`. D1 caps a single BLOB/row at 2 MB, so files are split
into 1.5 MB chunks. This is enough for the Free plan (5 files / 5 MB per job)
and works without a card.

If you enable billing and want R2 instead:

```powershell
npx wrangler r2 bucket create importguard-files
```

Then uncomment the `[[r2_buckets]]` block in `wrangler.toml`. The Worker uses R2
automatically when a `BUCKET` binding is present.

> Large bulk jobs (up to 50 MB) can exceed the Workers free-plan CPU/request
> limits. Use the Pro plan for heavy bulk uploads; tools and modest jobs work on
> the free plan.

## Legacy URLs

Angular route redirects keep old links working:

- `/validator.html` → `/validator`
- `/tools.html` → `/tools`
- `/shopify-csv-validator.html` → `/shopify-csv-validator`
- `/column-mapper.html` → `/column-mapper`
- `/guides.html`, `/pricing.html`, `/about.html` → their clean routes

Any unknown deep link falls back to the SPA shell through Workers Assets.

## Helper scripts

```powershell
# Terminal 1 — opens the API and Angular dev server in two windows
.\fullstack\scripts\start-dev.ps1

# Terminal 2 — register, validate, map, types, encoding, bulk job + downloads
.\fullstack\scripts\smoke-test.ps1
```

`smoke-test.ps1` starts the local Node API itself if none is running, runs every
endpoint against real sample data, and stops the API afterwards. Point it at
another deployment with `$env:API_BASE`.

```powershell
npm run smoke
```

The admin console has its own end-to-end test. It starts a throwaway API
instance with a temporary SQLite database and a test admin allowlist, then
checks analytics capture, access control, account suspension, job retry/delete,
site settings, the audit log and cleanup:

```powershell
npm run admin:smoke
```

## API surface

| Method | Route | Purpose |
| --- | --- | --- |
| GET | `/api` | Health check (includes db + storage driver names) |
| POST | `/api/auth/register` | Create account, returns JWT |
| POST | `/api/auth/login` | Sign in, returns JWT |
| GET | `/api/auth/google/config` | Whether Google sign-in is configured |
| POST | `/api/auth/google` | Verify a Google ID token, returns JWT |
| GET | `/api/auth/me` | Current user (authorized) |
| GET | `/api/site/config` | Public announcement/maintenance banner state |
| POST | `/api/analytics/pageview` | First-party page view beacon (bots/assets ignored) |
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
| GET | `/api/admin/overview` | KPIs, traffic, runtime status and recent activity |
| GET | `/api/admin/analytics?days=30` | Traffic series, top pages, referrers, countries, devices, tools, funnel |
| GET | `/api/admin/users?search=` | Search accounts with job counts |
| PATCH | `/api/admin/users/{id}` | Change plan (`Free`/`Pro`) or suspend/re-enable |
| DELETE | `/api/admin/users/{id}` | Delete an account, its jobs and stored files |
| GET | `/api/admin/jobs?status=` | List jobs with user, rows, errors and warnings |
| POST | `/api/admin/jobs/{id}/retry` | Reset and re-queue a job |
| DELETE | `/api/admin/jobs/{id}` | Delete a job and its stored files |
| POST | `/api/admin/cleanup` | Expire old job files and trim old analytics |
| GET | `/api/admin/settings` | Announcement/maintenance settings |
| PUT | `/api/admin/settings` | Update announcement/maintenance settings |
| GET | `/api/admin/audit?limit=50` | Admin action log |

Every `/api/admin/*` route requires a bearer token for an allowlisted email.
Anonymous callers get `401`; signed-in accounts that are not on the allowlist
get `403`.

Anonymous validation is capped by `ANON_TEXT_LIMIT` (1 MB). Bulk limits are
enforced per plan (`Free` / `Pro`).

## Security notes

- Set `JWT_SECRET` before any public deployment.
- Google sign-in verifies the ID token signature, issuer, audience, expiry and
  `email_verified` claim in the Worker. The client secret is not used.
- Billing and email verification are intentionally out of scope.
- The static tools in the repository root process files in the browser; the
  Angular build sends single-file text to the API and stores bulk files
  temporarily in D1 (or R2 when configured).
- Generated files are removed after `RETENTION_HOURS`.
- Admin access is an email allowlist (`ADMIN_EMAILS`) checked on every admin API
  request. The admin console can change plans, suspend or delete accounts, retry
  or delete jobs, edit site banners and purge expired files; every action is
  written to the `admin_audit` table. It shows account emails and job
  statistics, never uploaded file contents.
- First-party analytics store only path, referrer host, country, device, browser
  and a daily-rotating salted visitor hash. No cookies, IP addresses or file
  contents are stored.
- Bearer tokens are stored in `localStorage` by the Angular client.

## Verified flows

- All Angular routes, register/login and the authenticated dashboard render
  without console errors.
- Validator diagnoses required fields, invalid prices, duplicate SKUs, mixed
  dates and encoding issues, and returns a corrected CSV.
- Column mapper suggests mappings, updates the preview and exports the result.
- Type checker profiles columns and exports a normalised CSV.
- Encoding repair fixes mojibake (`CafÃ©` → `Café`), BOMs and whitespace.
- Register/login issues a JWT; bulk job creation queues files, the background
  worker writes corrected/report CSV, and downloads use the bearer token.
- `npm run smoke` passes against the local Node API and against the Worker on
  local D1 with D1-backed file storage (`wrangler dev`).
- `npm run admin:smoke` passes: analytics ignores bots and `/admin`, non-admins
  get `403`, suspended tokens stop working, plans/suspensions/deletions are
  audited, job retry/delete and site settings round-trip.

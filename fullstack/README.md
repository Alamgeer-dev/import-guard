# ImportGuard — Full Stack (Angular + Hono.js)

A full-stack version of the ImportGuard data import and validation toolkit.

- **Frontend:** Angular 21 (standalone components, signals, client-rendered routes)
- **Backend:** Hono.js on Node.js (plain ES modules, no build step)
- **Data:** SQLite via the built-in `node:sqlite` module (zero native install)
- **Auth:** JWT bearer tokens, passwords hashed with `scrypt`
- **Bulk jobs:** in-process queue + background worker
- **Storage:** temporary per-job files under `backend/App_Data/jobs`, deleted by an hourly cleanup job

The original static site lives in `..\ImportGuard` and remains usable offline.

## Layout

```
ImportGuard-FullStack/
  backend/
    src/
      index.js      Hono routes: auth, tools, jobs
      engine.js     CSV parser, profiles, diagnostics, mapper, type checker, encoding repair
      auth.js       scrypt passwords, JWT sign/verify, auth middleware
      db.js         node:sqlite schema + queries
      jobs.js       queue, background worker, retention cleanup
      storage.js    temporary file paths
    scripts/
      smoke.mjs     end-to-end API test
  ImportGuard.Web/  Angular app
  scripts/
    start-dev.ps1   opens the API and Angular dev server in two windows
    smoke-test.ps1  wrapper around backend/scripts/smoke.mjs
```

## Prerequisites

- Node.js 22.13+ (verified with 25.9; use 22 or 24 LTS for production)
- npm 10+

## Run the API

```powershell
cd "D:\GAG Project\ImportGuard-FullStack\backend"
npm install
npm start
```

The API listens on `http://localhost:5080` (override with `PORT`). On first start it creates `backend/App_Data/importguard.db` with the user and job tables using Node's built-in SQLite driver.

Useful environment variables:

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

## Run the Angular app

```powershell
cd "D:\GAG Project\ImportGuard-FullStack\ImportGuard.Web"
npm install --legacy-peer-deps
npm start
```

Open `http://localhost:4200`. The dev server proxies nothing — the app calls `http://localhost:5080` directly, and the API allows CORS from ports 4200 and 4000 on `localhost` and `127.0.0.1`.

Production build:

```powershell
npm run build
npm run serve:ssr:ImportGuard.Web
```

## Helper scripts

```powershell
# Terminal 1 — opens the API and Angular dev server in two windows
.\scripts\start-dev.ps1

# Terminal 2 — register, validate, map, types, encoding, bulk job + downloads
.\scripts\smoke-test.ps1
```

`smoke-test.ps1` starts the API itself if none is running, runs every endpoint against real sample data, and stops the API afterwards.

You can also run the API test directly:

```powershell
cd backend
npm run smoke
```

## API surface

| Method | Route | Purpose |
| --- | --- | --- |
| GET | `/` | Health check |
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

Anonymous validation is capped by `ANON_TEXT_LIMIT` (1 MB). Bulk limits are enforced per plan (`Free` / `Pro`).

## Security notes for this prototype

- Replace the `JWT_SECRET` fallback before any public deployment.
- Billing and email verification are intentionally out of scope.
- The static build processes files in the browser; the full-stack build sends single-file text to your own API and stores bulk files temporarily.
- Uploaded files are stored on the API host and removed after `RETENTION_HOURS`.

## Verified flows

- All 14 public pages, plus register/login and the authenticated dashboard, render with no console errors.
- Validator diagnoses required fields, invalid prices, duplicate SKUs, mixed dates and encoding issues, and returns a corrected CSV.
- Column mapper suggests mappings, updates the preview when a field changes, and exports the mapped file.
- Type checker profiles columns and exports a normalised CSV.
- Encoding repair fixes mojibake (`CafÃ©` → `Café`), BOMs, and whitespace inside quoted cells.
- Register/login issues a JWT; bulk job creation queues files, the worker writes corrected/report CSV, and downloads use the bearer token.

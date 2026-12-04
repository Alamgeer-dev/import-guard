# ImportGuard — Cloudflare deployment issue (resolved)

## Original problem

`/validator.html` looked correct on the Vercel deployment but was broken on
Cloudflare Workers (`import-guard.alamgeer-dev.workers.dev/validator.html`).

## Root cause

The Worker was not serving the same front end as the working deployment:

- It embedded a copy of the old static site inside `worker.js` and returned that
  HTML for a handful of `.html` routes.
- The embedded HTML pointed at `styles.css`, `js/csv-engine.js` and
  `js/site.js`, but the Worker only served a small hand-written subset of those
  assets, so the page loaded without its real stylesheet or JavaScript.
- The fallback `INDEX_HTML` was a separate hand-written page, not the Angular
  build, so Angular routes and legacy `.html` URLs diverged.

## Fix

The deployment is now a single Cloudflare Worker:

1. `fullstack/ImportGuard.Web` is built into
   `fullstack/ImportGuard.Web/dist/ImportGuard.Web/browser`.
2. `wrangler.toml` uploads that directory as Workers Assets and sets
   `not_found_handling = "single-page-application"`.
3. `fullstack/backend/src/worker.js` only handles `/api` and `/api/*`; every
   other request is served from `env.ASSETS`, with an explicit SPA fallback.
4. The embedded legacy HTML, CSS and JavaScript were removed from `worker.js`.
5. Angular route redirects keep `/validator.html`, `/tools.html`,
   `/guides.html`, `/pricing.html`, `/about.html` and the platform
   `.html` URLs working.

## Deploy

```powershell
npm run build
npx wrangler d1 migrations apply importguard --remote
npx wrangler secret put JWT_SECRET
npx wrangler deploy
```

See [`fullstack/README.md`](fullstack/README.md) for the complete Cloudflare
deployment guide. There is no Vercel deployment path any more.

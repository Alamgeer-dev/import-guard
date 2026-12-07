/* Cloudflare Workers entry point.
 *
 * The Worker serves both halves of ImportGuard:
 *   - the Angular SPA, uploaded as Workers Assets (env.ASSETS)
 *   - the Hono API on /api and /api/*
 *
 * Bindings (see wrangler.toml):
 *   DB      D1 database (required)
 *   BUCKET  R2 bucket (optional; D1-backed storage is used when absent)
 *   ASSETS  Workers Assets binding for the Angular build
 *
 * Secrets/vars: JWT_SECRET and the optional plan/retention limits.
 */
import { createApp } from './app.js';
import { createD1Db } from './db/d1.js';
import { runCleanup } from './process.js';
import { createR2Storage } from './storage/r2.js';
import { createD1Storage } from './storage/d1.js';

const APP_ROUTES = new Set([
  '/tools',
  '/validator',
  '/shopify-csv-validator',
  '/woocommerce-csv-validator',
  '/hubspot-csv-validator',
  '/salesforce-csv-validator',
  '/magento-csv-validator',
  '/column-mapper',
  '/data-type-checker',
  '/encoding-repair',
  '/guides',
  '/guides/shopify-invalid-variant-error',
  '/guides/five-csv-errors-that-break-imports',
  '/guides/fix-mixed-date-formats-csv',
  '/guides/fix-cafe-mojibake-csv-encoding',
  '/guides/migrate-products-between-platforms',
  '/guides/hubspot-contact-import-checklist',
  '/pricing',
  '/about',
  '/login',
  '/register',
  '/dashboard',
  '/admin',
]);

const LEGACY_REDIRECTS = new Map(
  [...APP_ROUTES].map((route) => [`${route}.html`, route]),
);
LEGACY_REDIRECTS.set('/index.html', '/');
LEGACY_REDIRECTS.set('/index.csr.html', '/');

const NOINDEX_PATHS = new Map([
  ['/login', 'noindex, follow'],
  ['/register', 'noindex, follow'],
  ['/dashboard', 'noindex, nofollow'],
  ['/admin', 'noindex, nofollow'],
]);

function configFromEnv(env) {
  return {
    jwtSecret: env.JWT_SECRET,
    jwtExpiryDays: env.JWT_EXPIRY_DAYS,
    googleClientId: env.GOOGLE_CLIENT_ID,
    anonTextLimit: env.ANON_TEXT_LIMIT,
    freeMaxFiles: env.FREE_MAX_FILES,
    freeMaxBytes: env.FREE_MAX_BYTES,
    proMaxFiles: env.PRO_MAX_FILES,
    proMaxBytes: env.PRO_MAX_BYTES,
    retentionHours: env.RETENTION_HOURS,
    adminEmails: env.ADMIN_EMAILS,
    analyticsRetentionDays: env.ANALYTICS_RETENTION_DAYS,
  };
}

let schemaReady = null;

async function apiFetch(request, env, ctx) {
  if (!env.DB) {
    return Response.json(
      { message: 'The database is not configured for this deployment.' },
      { status: 503 },
    );
  }

  const db = createD1Db(env.DB);

  // DDL is idempotent but expensive; run it once per isolate, not per request.
  if (!schemaReady) {
    schemaReady = db.ensureSchema().catch((err) => {
      schemaReady = null;
      throw err;
    });
  }
  await schemaReady;

  const storage = env.BUCKET ? createR2Storage(env.BUCKET) : createD1Storage(env.DB);

  // Build per request so background work uses this request's waitUntil.
  const app = createApp({
    db,
    storage,
    config: configFromEnv(env),
    background: (promise) => ctx.waitUntil(promise.catch(() => {})),
  });

  return app.fetch(request, env, ctx);
}

function withStatus(response, status, pathname) {
  const headers = new Headers(response.headers);
  const robots = NOINDEX_PATHS.get(pathname);
  const isPrivate = Boolean(robots) || status === 404;
  headers.set(
    'cache-control',
    isPrivate
      ? 'no-store'
      : 'public, max-age=0, s-maxage=3600, must-revalidate',
  );
  if (isPrivate) {
    headers.set('x-robots-tag', robots || 'noindex, nofollow');
  }
  return new Response(response.body, { status, headers });
}

/** Cache hashed bundles for a year and stable images for a day. */
function withAssetCache(response, pathname) {
  if (!response.ok) return response;
  const hashed = /[-.][A-Za-z0-9_-]{8,}\.(js|css)$/i.test(pathname);
  const image = /\.(png|jpe?g|webp|svg|ico|woff2?)$/i.test(pathname);
  const cache = hashed
    ? 'public, max-age=31536000, immutable'
    : image
      ? 'public, max-age=86400'
      : null;
  if (!cache) return response;
  const headers = new Headers(response.headers);
  headers.set('cache-control', cache);
  return new Response(response.body, { status: response.status, headers });
}

async function assetFetch(request, env) {
  if (!env.ASSETS) {
    return new Response('The static assets binding is not configured.', { status: 500 });
  }

  const url = new URL(request.url);
  const pathname = url.pathname;

  const legacy = LEGACY_REDIRECTS.get(pathname);
  if (legacy && (request.method === 'GET' || request.method === 'HEAD')) {
    return Response.redirect(new URL(legacy, url).toString(), 301);
  }

  if (pathname.length > 1 && pathname.endsWith('/')) {
    return Response.redirect(new URL(pathname.replace(/\/+$/, '') + url.search, url).toString(), 301);
  }

  const shellRequest = (path) => new Request(new URL(path, url).toString(), {
    method: request.method,
    headers: request.headers,
    redirect: 'manual',
  });

  const fetchShell = async () => {
    for (const shellPath of ['/index.csr.html', '/index.html']) {
      const response = await env.ASSETS.fetch(shellRequest(shellPath));
      if (response.status !== 404) return response;
    }
    return new Response('Not found', { status: 404 });
  };

  // Serve a prerendered route's HTML, falling back to the SPA shell.
  const serveHtml = async (routePath) => {
    const prerendered = routePath === '/' ? '/index.html' : `${routePath}/index.html`;
    const response = await env.ASSETS.fetch(shellRequest(prerendered));
    if (response.status !== 404) return response;
    return fetchShell();
  };

  if (pathname === '/' || APP_ROUTES.has(pathname)) {
    const response = await serveHtml(pathname);
    return withStatus(response, 200, pathname);
  }

  const response = await env.ASSETS.fetch(request);
  if (response.status !== 404) return withAssetCache(response, pathname);

  if (request.method !== 'GET' && request.method !== 'HEAD') return response;

  // Never boot the SPA for a missing asset such as /missing.png.
  const lastSegment = pathname.slice(pathname.lastIndexOf('/') + 1);
  if (lastSegment.includes('.')) return response;

  // Unknown route: render the SPA's not-found page, but return a real 404.
  const shell = await fetchShell();
  if (shell.status === 404) return response;
  return withStatus(shell, 404, '/404');
}

export default {
  async fetch(request, env, ctx) {
    const pathname = new URL(request.url).pathname;

    if (pathname === '/api' || pathname.startsWith('/api/')) {
      return apiFetch(request, env, ctx);
    }

    return assetFetch(request, env);
  },

  /** Daily retention: expire temporary job files and trim old analytics. */
  async scheduled(event, env, ctx) {
    if (!env.DB) return;

    const db = createD1Db(env.DB);
    const storage = env.BUCKET ? createR2Storage(env.BUCKET) : createD1Storage(env.DB);
    const config = configFromEnv(env);

    ctx.waitUntil(runCleanup({
      db,
      storage,
      retentionHours: Number(config.retentionHours) || 24,
      analyticsRetentionDays: Number(config.analyticsRetentionDays) || 180,
    }).catch((err) => console.error('Scheduled cleanup failed:', err)));
  },
};

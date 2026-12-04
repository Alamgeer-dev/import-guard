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
import { createR2Storage } from './storage/r2.js';
import { createD1Storage } from './storage/d1.js';

function configFromEnv(env) {
  return {
    jwtSecret: env.JWT_SECRET,
    jwtExpiryDays: env.JWT_EXPIRY_DAYS,
    anonTextLimit: env.ANON_TEXT_LIMIT,
    freeMaxFiles: env.FREE_MAX_FILES,
    freeMaxBytes: env.FREE_MAX_BYTES,
    proMaxFiles: env.PRO_MAX_FILES,
    proMaxBytes: env.PRO_MAX_BYTES,
    retentionHours: env.RETENTION_HOURS,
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

async function assetFetch(request, env) {
  if (!env.ASSETS) {
    return new Response('The static assets binding is not configured.', { status: 500 });
  }

  const response = await env.ASSETS.fetch(request);
  if (response.status !== 404) return response;

  // `not_found_handling = "single-page-application"` normally handles this,
  // but keep an explicit fallback so deep Angular links always boot the SPA.
  if (request.method !== 'GET' && request.method !== 'HEAD') return response;

  const url = new URL(request.url);
  const indexRequest = new Request(new URL('/index.html', url).toString(), {
    method: request.method,
    headers: request.headers,
    redirect: 'manual',
  });
  const indexResponse = await env.ASSETS.fetch(indexRequest);
  if (indexResponse.status === 404) return response;

  return indexResponse;
}

export default {
  async fetch(request, env, ctx) {
    const pathname = new URL(request.url).pathname;

    if (pathname === '/api' || pathname.startsWith('/api/')) {
      return apiFetch(request, env, ctx);
    }

    return assetFetch(request, env);
  },
};

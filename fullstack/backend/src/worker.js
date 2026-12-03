/* Cloudflare Workers entry point.
 *
 * Bindings (see wrangler.toml):
 *   DB      D1 database
 *   BUCKET  R2 bucket
 * Secrets/vars: JWT_SECRET and optional limits.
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

export default {
  async fetch(request, env, ctx) {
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
  },
};

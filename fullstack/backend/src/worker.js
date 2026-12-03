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

let appPromise = null;

export default {
  async fetch(request, env, ctx) {
    if (!appPromise) {
      appPromise = (async () => {
        const db = createD1Db(env.DB);
        await db.ensureSchema();
        const storage = createR2Storage(env.BUCKET);
        return createApp({
          db,
          storage,
          config: configFromEnv(env),
          background: (promise) => ctx.waitUntil(promise.catch(() => {})),
        });
      })();
    }
    const app = await appPromise;
    return app.fetch(request, env, ctx);
  },
};

/* Vercel entry point.
 *
 * Uses Postgres for the database (DATABASE_URL / POSTGRES_URL) and Vercel Blob
 * for job files (BLOB_READ_WRITE_TOKEN). A single app instance is cached per
 * warm serverless instance.
 */
import { createApp } from './app.js';
import { getPostgresDb } from './db/postgres.js';
import { createVercelBlobStorage } from './storage/blob.js';

function configFromEnv() {
  return {
    jwtSecret: process.env.JWT_SECRET,
    jwtExpiryDays: process.env.JWT_EXPIRY_DAYS,
    anonTextLimit: process.env.ANON_TEXT_LIMIT,
    freeMaxFiles: process.env.FREE_MAX_FILES,
    freeMaxBytes: process.env.FREE_MAX_BYTES,
    proMaxFiles: process.env.PRO_MAX_FILES,
    proMaxBytes: process.env.PRO_MAX_BYTES,
    retentionHours: process.env.RETENTION_HOURS,
  };
}

let appPromise = null;

export function getVercelApp() {
  if (!appPromise) {
    appPromise = (async () => {
      const db = await getPostgresDb();
      const storage = createVercelBlobStorage();

      let background;
      try {
        const { waitUntil } = await import('@vercel/functions');
        background = (promise) => {
          try {
            waitUntil(promise);
          } catch {
            promise.catch(() => {});
          }
        };
      } catch {
        background = (promise) => { promise.catch(() => {}); };
      }

      return createApp({ db, storage, config: configFromEnv(), background });
    })();
  }
  return appPromise;
}

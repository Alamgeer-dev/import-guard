/* Cloudflare Workers entry point (also usable as fallback).
 *
 * Uses D1 for the database and D1-backed file storage.
 * Same API surface as the Vercel version but with Cloudflare-native bindings.
 */
import { createApp } from './app.js';
import { getPostgresDb } from './db/postgres.js';
import { createD1Storage } from './storage/d1.js';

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

function lazyDatabase() {
  let resolved = null;
  const get = () => {
    if (!resolved) resolved = getPostgresDb();
    return resolved;
  };

  return {
    driver: 'postgres',
    get isConfigured() {
      return Boolean(process.env.DATABASE_URL || process.env.POSTGRES_URL || process.env.POSTGRES_PRISMA_URL);
    },
    findUserByEmail: (...args) => get().then((db) => db.findUserByEmail(...args)),
    findUserById: (...args) => get().then((db) => db.findUserById(...args)),
    createUser: (...args) => get().then((db) => db.createUser(...args)),
    createJob: (...args) => get().then((db) => db.createJob(...args)),
    addJobFile: (...args) => get().then((db) => db.addJobFile(...args)),
    setOriginalRef: (...args) => get().then((db) => db.setOriginalRef(...args)),
    listJobs: (...args) => get().then((db) => db.listJobs(...args)),
    getJobForUser: (...args) => get().then((db) => db.getJobForUser(...args)),
    getJobById: (...args) => get().then((db) => db.getJobById(...args)),
    getRawFiles: (...args) => get().then((db) => db.getRawFiles(...args)),
    getFileForUser: (...args) => get().then((db) => db.getFileForUser(...args)),
    saveFileResult: (...args) => get().then((db) => db.saveFileResult(...args)),
    saveJobStatus: (...args) => get().then((db) => db.saveJobStatus(...args)),
    expiredFiles: (...args) => get().then((db) => db.expiredFiles(...args)),
    clearStoredFiles: (...args) => get().then((db) => db.clearStoredFiles(...args)),
  };
}

let appPromise = null;

export function getVercelApp() {
  if (!appPromise) {
    appPromise = (async () => {
      const storage = createD1Storage();

      let background;
      try {
        // @vercel/functions is no longer a dependency; fall back to no-op waitUntil
        background = (promise) => { promise.catch(() => {}); };
      } catch {
        background = (promise) => { promise.catch(() => {}); }
      }

      return createApp({
        db: lazyDatabase(),
        storage,
        config: configFromEnv(),
        background,
      });
    })();
  }
  return appPromise;
}

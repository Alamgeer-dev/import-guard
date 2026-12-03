/* Vercel entry point.
 *
 * Uses Postgres for the database (DATABASE_URL / POSTGRES_URL) and Vercel Blob
 * for job files (BLOB_READ_WRITE_TOKEN).
 *
 * The database is resolved lazily so the anonymous tool endpoints still work
 * while a project is being configured (or if only the validator is needed).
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

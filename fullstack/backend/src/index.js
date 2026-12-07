/* Local development entry point (Node).
 * Run with `npm start` from the backend folder.
 * Uses SQLite + filesystem storage for local development.
 * Production target: Cloudflare Workers with D1 (see worker.js).
 */
import { serve } from '@hono/node-server';

import { createApp } from './app.js';
import { createSqliteDb } from './db/sqlite.js';
import { createFsStorage } from './storage/fs.js';
import { runCleanup } from './process.js';

const PORT = Number(process.env.PORT || 5080);

const config = {
  jwtSecret: process.env.JWT_SECRET || 'importguard-dev-secret-change-me',
  jwtExpiryDays: process.env.JWT_EXPIRY_DAYS,
  googleClientId: process.env.GOOGLE_CLIENT_ID,
  anonTextLimit: process.env.ANON_TEXT_LIMIT,
  freeMaxFiles: process.env.FREE_MAX_FILES,
  freeMaxBytes: process.env.FREE_MAX_BYTES,
  proMaxFiles: process.env.PRO_MAX_FILES,
  proMaxBytes: process.env.PRO_MAX_BYTES,
  retentionHours: process.env.RETENTION_HOURS,
  adminEmails: process.env.ADMIN_EMAILS,
  analyticsRetentionDays: process.env.ANALYTICS_RETENTION_DAYS,
};

const db = createSqliteDb({ dbPath: process.env.DB_PATH });
const storage = createFsStorage();

const app = createApp({
  db,
  storage,
  config,
  background: (promise) => { promise.catch((err) => console.error('Background task failed:', err)); },
});

const retentionHours = Number(process.env.RETENTION_HOURS || 24);
const cleanupTimer = setInterval(() => {
  runCleanup({ db, storage, retentionHours }).catch(() => { /* best effort */ });
}, 60 * 60 * 1000);
cleanupTimer.unref?.();

serve({ fetch: app.fetch, port: PORT }, (info) => {
  console.log(`ImportGuard API listening on http://localhost:${info.port}`);
});

export default app;

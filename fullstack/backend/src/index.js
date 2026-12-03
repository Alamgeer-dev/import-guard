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
  anonTextLimit: process.env.ANON_TEXT_LIMIT,
  freeMaxFiles: process.env.FREE_MAX_FILES,
  freeMaxBytes: process.env.FREE_MAX_BYTES,
  proMaxFiles: process.env.PRO_MAX_FILES,
  proMaxBytes: process.env.PRO_MAX_BYTES,
  retentionHours: process.env.RETENTION_HOURS,
};

const db = createSqliteDb({ dbPath: process.env.DB_PATH });
const storage = createFsStorage();

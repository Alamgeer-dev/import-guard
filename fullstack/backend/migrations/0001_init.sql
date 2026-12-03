-- ImportGuard schema for Cloudflare D1.
-- Apply with: npx wrangler d1 migrations apply importguard --remote

CREATE TABLE IF NOT EXISTS users (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  email          TEXT NOT NULL UNIQUE,
  password_hash  TEXT NOT NULL,
  password_salt  TEXT NOT NULL,
  plan           TEXT NOT NULL DEFAULT 'Free',
  created_at     TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS jobs (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id        INTEGER NOT NULL,
  platform       TEXT NOT NULL DEFAULT 'generic',
  status         TEXT NOT NULL DEFAULT 'Queued',
  created_at     TEXT NOT NULL,
  completed_at   TEXT,
  error_message  TEXT
);

CREATE TABLE IF NOT EXISTS job_files (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  job_id         INTEGER NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
  original_name  TEXT NOT NULL,
  original_file  TEXT,
  corrected_file TEXT,
  report_file    TEXT,
  status         TEXT NOT NULL DEFAULT 'Queued',
  rows           INTEGER NOT NULL DEFAULT 0,
  errors         INTEGER NOT NULL DEFAULT 0,
  warnings       INTEGER NOT NULL DEFAULT 0,
  readiness      INTEGER NOT NULL DEFAULT 0,
  error_message  TEXT
);

CREATE INDEX IF NOT EXISTS idx_jobs_user ON jobs(user_id);
CREATE INDEX IF NOT EXISTS idx_job_files_job ON job_files(job_id);

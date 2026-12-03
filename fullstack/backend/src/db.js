import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
export const backendRoot = path.resolve(here, '..');
export const dataRoot = path.join(backendRoot, 'App_Data');

mkdirSync(dataRoot, { recursive: true });

const dbPath = process.env.DB_PATH
  ? path.resolve(process.env.DB_PATH)
  : path.join(dataRoot, 'importguard.db');

export const db = new DatabaseSync(dbPath);

db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;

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
`);

export const now = () => new Date().toISOString();

/* ---------------- users ---------------- */

const stmtFindUserByEmail = db.prepare('SELECT * FROM users WHERE email = ?');
const stmtFindUserById = db.prepare('SELECT * FROM users WHERE id = ?');
const stmtInsertUser = db.prepare(
  'INSERT INTO users (email, password_hash, password_salt, plan, created_at) VALUES (?, ?, ?, ?, ?)'
);

export function findUserByEmail(email) {
  return stmtFindUserByEmail.get(String(email).toLowerCase()) ?? null;
}

export function findUserById(id) {
  return stmtFindUserById.get(Number(id)) ?? null;
}

export function createUser({ email, passwordHash, passwordSalt }) {
  const info = stmtInsertUser.run(String(email).toLowerCase(), passwordHash, passwordSalt, 'Free', now());
  return findUserById(Number(info.lastInsertRowid));
}

/* ---------------- jobs ---------------- */

const stmtInsertJob = db.prepare(
  'INSERT INTO jobs (user_id, platform, status, created_at) VALUES (?, ?, ?, ?)'
);
const stmtInsertJobFile = db.prepare(
  'INSERT INTO job_files (job_id, original_name, status) VALUES (?, ?, ?)'
);
const stmtJobsForUser = db.prepare(`
  SELECT id, platform, status, created_at AS createdAt, completed_at AS completedAt, error_message AS errorMessage
  FROM jobs WHERE user_id = ? ORDER BY id DESC LIMIT 50
`);
const stmtJobForUser = db.prepare(`
  SELECT id, platform, status, created_at AS createdAt, completed_at AS completedAt, error_message AS errorMessage
  FROM jobs WHERE id = ? AND user_id = ?
`);
const stmtFilesForJob = db.prepare(`
  SELECT id, original_name AS originalName, status, rows, errors, warnings, readiness,
         error_message AS errorMessage
  FROM job_files WHERE job_id = ? ORDER BY id
`);
const stmtJobById = db.prepare('SELECT * FROM jobs WHERE id = ?');
const stmtFilesRaw = db.prepare('SELECT * FROM job_files WHERE job_id = ? ORDER BY id');
const stmtFileForUser = db.prepare(`
  SELECT f.* FROM job_files f JOIN jobs j ON j.id = f.job_id
  WHERE f.id = ? AND f.job_id = ? AND j.user_id = ?
`);
const stmtUpdateFileResult = db.prepare(`
  UPDATE job_files SET status = ?, rows = ?, errors = ?, warnings = ?, readiness = ?,
    corrected_file = ?, report_file = ?, error_message = ? WHERE id = ?
`);
const stmtUpdateJobStatus = db.prepare(
  'UPDATE jobs SET status = ?, completed_at = ?, error_message = ? WHERE id = ?'
);
const stmtExpiredFiles = db.prepare(`
  SELECT f.id, f.job_id AS jobId FROM job_files f JOIN jobs j ON j.id = f.job_id
  WHERE j.created_at < ?
`);
const stmtClearFiles = db.prepare(
  'UPDATE job_files SET corrected_file = NULL, report_file = NULL WHERE id = ?'
);

export function createJob(userId, platform) {
  const info = stmtInsertJob.run(Number(userId), platform || 'generic', 'Queued', now());
  const jobId = Number(info.lastInsertRowid);
  return { id: jobId };
}

export function addJobFile(jobId, originalName) {
  const info = stmtInsertJobFile.run(Number(jobId), String(originalName).slice(0, 255), 'Queued');
  return Number(info.lastInsertRowid);
}

export function listJobs(userId) {
  const jobs = stmtJobsForUser.all(Number(userId));
  return jobs.map((j) => ({ ...j, files: stmtFilesForJob.all(j.id) }));
}

export function getJobForUser(jobId, userId) {
  const job = stmtJobForUser.get(Number(jobId), Number(userId));
  if (!job) return null;
  return { ...job, files: stmtFilesForJob.all(job.id) };
}

export function getJobById(jobId) {
  return stmtJobById.get(Number(jobId)) ?? null;
}

export function getRawFiles(jobId) {
  return stmtFilesRaw.all(Number(jobId));
}

export function getFileForUser(jobId, fileId, userId) {
  return stmtFileForUser.get(Number(fileId), Number(jobId), Number(userId)) ?? null;
}

export function saveFileResult(fileId, result) {
  stmtUpdateFileResult.run(
    result.status,
    result.rows,
    result.errors,
    result.warnings,
    result.readiness,
    result.correctedFile ?? null,
    result.reportFile ?? null,
    result.errorMessage ?? null,
    Number(fileId)
  );
}

export function saveJobStatus(jobId, status, completedAt, errorMessage) {
  stmtUpdateJobStatus.run(status, completedAt, errorMessage ?? null, Number(jobId));
}

export function expiredFiles(cutoffIso) {
  return stmtExpiredFiles.all(cutoffIso);
}

export function clearStoredFiles(fileId) {
  stmtClearFiles.run(Number(fileId));
}

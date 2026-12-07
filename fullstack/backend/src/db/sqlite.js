/* Local development database driver: Node's built-in SQLite.
 * Every method is async so route code is identical across platforms.
 */
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));

const SCHEMA = `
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
`;

const now = () => new Date().toISOString();

export function createSqliteDb(options = {}) {
  const backendRoot = path.resolve(here, '..', '..');
  const dataRoot = options.dataRoot || path.join(backendRoot, 'App_Data');
  mkdirSync(dataRoot, { recursive: true });

  const dbPath = options.dbPath
    ? path.resolve(options.dbPath)
    : process.env.DB_PATH
      ? path.resolve(process.env.DB_PATH)
      : path.join(dataRoot, 'importguard.db');

  const db = new DatabaseSync(dbPath);
  db.exec(SCHEMA);

  // Upgrade databases created before job files tracked their storage reference.
  const columns = db.prepare('PRAGMA table_info(job_files)').all().map((c) => c.name);
  if (!columns.includes('original_file')) {
    db.exec('ALTER TABLE job_files ADD COLUMN original_file TEXT');
  }

  const stmt = {
    findUserByEmail: db.prepare('SELECT * FROM users WHERE email = ?'),
    findUserById: db.prepare('SELECT * FROM users WHERE id = ?'),
    insertUser: db.prepare(
      'INSERT INTO users (email, password_hash, password_salt, plan, created_at) VALUES (?, ?, ?, ?, ?)',
    ),
    insertJob: db.prepare(
      'INSERT INTO jobs (user_id, platform, status, created_at) VALUES (?, ?, ?, ?)',
    ),
    insertJobFile: db.prepare(
      'INSERT INTO job_files (job_id, original_name, status) VALUES (?, ?, ?)',
    ),
    jobsForUser: db.prepare(`
      SELECT id, platform, status, created_at AS createdAt, completed_at AS completedAt, error_message AS errorMessage
      FROM jobs WHERE user_id = ? ORDER BY id DESC LIMIT 50
    `),
    jobForUser: db.prepare(`
      SELECT id, platform, status, created_at AS createdAt, completed_at AS completedAt, error_message AS errorMessage
      FROM jobs WHERE id = ? AND user_id = ?
    `),
    filesForJob: db.prepare(`
      SELECT id, original_name AS originalName, status, rows, errors, warnings, readiness,
             error_message AS errorMessage
      FROM job_files WHERE job_id = ? ORDER BY id
    `),
    jobById: db.prepare('SELECT * FROM jobs WHERE id = ?'),
    filesRaw: db.prepare('SELECT * FROM job_files WHERE job_id = ? ORDER BY id'),
    fileForUser: db.prepare(`
      SELECT f.* FROM job_files f JOIN jobs j ON j.id = f.job_id
      WHERE f.id = ? AND f.job_id = ? AND j.user_id = ?
    `),
    updateFileResult: db.prepare(`
      UPDATE job_files SET status = ?, rows = ?, errors = ?, warnings = ?, readiness = ?,
        corrected_file = ?, report_file = ?, error_message = ? WHERE id = ?
    `),
    updateOriginalRef: db.prepare('UPDATE job_files SET original_file = ? WHERE id = ?'),
    updateJobStatus: db.prepare(
      'UPDATE jobs SET status = ?, completed_at = ?, error_message = ? WHERE id = ?',
    ),
    expiredFiles: db.prepare(`
      SELECT f.id, f.job_id AS jobId, f.original_file AS original_file,
             f.corrected_file AS corrected_file, f.report_file AS report_file
      FROM job_files f JOIN jobs j ON j.id = f.job_id
      WHERE j.created_at < ?
        AND (f.original_file IS NOT NULL OR f.corrected_file IS NOT NULL OR f.report_file IS NOT NULL)
    `),
    clearFiles: db.prepare(
      'UPDATE job_files SET original_file = NULL, corrected_file = NULL, report_file = NULL WHERE id = ?',
    ),
    adminTotals: db.prepare(`SELECT
      (SELECT COUNT(*) FROM users) AS users,
      (SELECT COUNT(*) FROM jobs) AS jobs,
      (SELECT COUNT(*) FROM job_files) AS files,
      (SELECT COALESCE(SUM(rows), 0) FROM job_files) AS rowsProcessed,
      (SELECT COALESCE(SUM(errors), 0) FROM job_files) AS errors,
      (SELECT COALESCE(SUM(warnings), 0) FROM job_files) AS warnings,
      (SELECT COUNT(*) FROM jobs WHERE status = 'Completed') AS completed,
      (SELECT COUNT(*) FROM jobs WHERE status = 'Failed') AS failed,
      (SELECT COUNT(*) FROM jobs WHERE status IN ('Queued', 'Running')) AS active`),
    adminPlatformCounts: db.prepare(
      'SELECT platform, COUNT(*) AS count FROM jobs GROUP BY platform ORDER BY count DESC',
    ),
    adminRecentUsers: db.prepare(`SELECT u.id, u.email, u.plan, u.created_at AS createdAt,
        (SELECT COUNT(*) FROM jobs j WHERE j.user_id = u.id) AS jobs
      FROM users u ORDER BY u.id DESC LIMIT 12`),
    adminRecentJobs: db.prepare(`SELECT j.id, j.platform, j.status, j.created_at AS createdAt,
        u.email AS userEmail,
        (SELECT COUNT(*) FROM job_files f WHERE f.job_id = j.id) AS files,
        (SELECT COALESCE(SUM(f.rows), 0) FROM job_files f WHERE f.job_id = j.id) AS rowsProcessed,
        (SELECT COALESCE(SUM(f.errors), 0) FROM job_files f WHERE f.job_id = j.id) AS errors,
        (SELECT COALESCE(SUM(f.warnings), 0) FROM job_files f WHERE f.job_id = j.id) AS warnings
      FROM jobs j LEFT JOIN users u ON u.id = j.user_id
      ORDER BY j.id DESC LIMIT 20`),
  };

  return {
    driver: 'sqlite',

    async findUserByEmail(email) {
      return stmt.findUserByEmail.get(normalizeEmail(email)) ?? null;
    },
    async findUserById(id) {
      return stmt.findUserById.get(Number(id)) ?? null;
    },
    async createUser({ email, passwordHash, passwordSalt }) {
      const info = stmt.insertUser.run(normalizeEmail(email), passwordHash, passwordSalt, 'Free', now());
      return stmt.findUserById.get(Number(info.lastInsertRowid)) ?? null;
    },

    async createJob(userId, platform) {
      const info = stmt.insertJob.run(Number(userId), platform || 'generic', 'Queued', now());
      return { id: Number(info.lastInsertRowid) };
    },
    async addJobFile(jobId, originalName) {
      const info = stmt.insertJobFile.run(Number(jobId), String(originalName).slice(0, 255), 'Queued');
      return Number(info.lastInsertRowid);
    },
    async setOriginalRef(fileId, ref) {
      stmt.updateOriginalRef.run(ref ?? null, Number(fileId));
    },
    async listJobs(userId) {
      const jobs = stmt.jobsForUser.all(Number(userId));
      return jobs.map((j) => ({ ...j, files: stmt.filesForJob.all(j.id) }));
    },
    async getJobForUser(jobId, userId) {
      const job = stmt.jobForUser.get(Number(jobId), Number(userId));
      if (!job) return null;
      return { ...job, files: stmt.filesForJob.all(job.id) };
    },
    async getJobById(jobId) {
      return stmt.jobById.get(Number(jobId)) ?? null;
    },
    async getRawFiles(jobId) {
      return stmt.filesRaw.all(Number(jobId));
    },
    async getFileForUser(jobId, fileId, userId) {
      return stmt.fileForUser.get(Number(fileId), Number(jobId), Number(userId)) ?? null;
    },
    async saveFileResult(fileId, result) {
      stmt.updateFileResult.run(
        result.status,
        result.rows,
        result.errors,
        result.warnings,
        result.readiness,
        result.correctedFile ?? null,
        result.reportFile ?? null,
        result.errorMessage ?? null,
        Number(fileId),
      );
    },
    async saveJobStatus(jobId, status, completedAt, errorMessage) {
      stmt.updateJobStatus.run(status, completedAt ?? null, errorMessage ?? null, Number(jobId));
    },
    async expiredFiles(cutoffIso) {
      return stmt.expiredFiles.all(cutoffIso);
    },
    async clearStoredFiles(fileId) {
      stmt.clearFiles.run(Number(fileId));
    },

    async adminOverview() {
      return {
        totals: stmt.adminTotals.get(),
        platformCounts: stmt.adminPlatformCounts.all(),
        recentUsers: stmt.adminRecentUsers.all(),
        recentJobs: stmt.adminRecentJobs.all(),
      };
    },

    async ensureSchema() {},
    async close() {
      try { db.close(); } catch { /* ignore */ }
    },
  };
}

function normalizeEmail(email) {
  return String(email || '').trim().toLowerCase();
}

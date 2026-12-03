/* Vercel/serverless database driver: Postgres (Neon, Vercel Postgres, Supabase,
 * or any Postgres connection string). Queries use parameter placeholders $n and
 * quote camelCase aliases so result keys match the other drivers.
 */
import pg from 'pg';

const { Pool } = pg;

const SCHEMA = `
  CREATE TABLE IF NOT EXISTS users (
    id             SERIAL PRIMARY KEY,
    email          TEXT NOT NULL UNIQUE,
    password_hash  TEXT NOT NULL,
    password_salt  TEXT NOT NULL,
    plan           TEXT NOT NULL DEFAULT 'Free',
    created_at     TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS jobs (
    id             SERIAL PRIMARY KEY,
    user_id        INTEGER NOT NULL,
    platform       TEXT NOT NULL DEFAULT 'generic',
    status         TEXT NOT NULL DEFAULT 'Queued',
    created_at     TEXT NOT NULL,
    completed_at   TEXT,
    error_message  TEXT
  );

  CREATE TABLE IF NOT EXISTS job_files (
    id             SERIAL PRIMARY KEY,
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
const normalizeEmail = (email) => String(email || '').trim().toLowerCase();

export async function createPostgresDb(connectionString, options = {}) {
  if (!connectionString) {
    throw new Error(
      'No database configured. Set DATABASE_URL (or POSTGRES_URL) to a Postgres connection string.',
    );
  }

  const pool = new Pool({
    connectionString,
    max: options.max ?? 1,
    idleTimeoutMillis: 10_000,
    connectionTimeoutMillis: 10_000,
    ssl: /localhost|127\.0\.0\.1/.test(connectionString) ? false : { rejectUnauthorized: false },
  });

  const q = (text, params = []) => pool.query(text, params);

  await q(SCHEMA);

  return {
    driver: 'postgres',

    async findUserByEmail(email) {
      const { rows } = await q('SELECT * FROM users WHERE email = $1', [normalizeEmail(email)]);
      return rows[0] ?? null;
    },
    async findUserById(id) {
      const { rows } = await q('SELECT * FROM users WHERE id = $1', [Number(id)]);
      return rows[0] ?? null;
    },
    async createUser({ email, passwordHash, passwordSalt }) {
      const { rows } = await q(
        `INSERT INTO users (email, password_hash, password_salt, plan, created_at)
         VALUES ($1, $2, $3, $4, $5) RETURNING *`,
        [normalizeEmail(email), passwordHash, passwordSalt, 'Free', now()],
      );
      return rows[0] ?? null;
    },

    async createJob(userId, platform) {
      const { rows } = await q(
        `INSERT INTO jobs (user_id, platform, status, created_at)
         VALUES ($1, $2, $3, $4) RETURNING id`,
        [Number(userId), platform || 'generic', 'Queued', now()],
      );
      return { id: rows[0].id };
    },
    async addJobFile(jobId, originalName) {
      const { rows } = await q(
        `INSERT INTO job_files (job_id, original_name, status)
         VALUES ($1, $2, $3) RETURNING id`,
        [Number(jobId), String(originalName).slice(0, 255), 'Queued'],
      );
      return rows[0].id;
    },
    async setOriginalRef(fileId, ref) {
      await q('UPDATE job_files SET original_file = $1 WHERE id = $2', [ref ?? null, Number(fileId)]);
    },
    async listJobs(userId) {
      const { rows: jobs } = await q(
        `SELECT id, platform, status, created_at AS "createdAt",
                completed_at AS "completedAt", error_message AS "errorMessage"
         FROM jobs WHERE user_id = $1 ORDER BY id DESC LIMIT 50`,
        [Number(userId)],
      );
      for (const job of jobs) {
        const { rows: files } = await q(
          `SELECT id, original_name AS "originalName", status, rows, errors, warnings, readiness,
                  error_message AS "errorMessage"
           FROM job_files WHERE job_id = $1 ORDER BY id`,
          [job.id],
        );
        job.files = files;
      }
      return jobs;
    },
    async getJobForUser(jobId, userId) {
      const { rows } = await q(
        `SELECT id, platform, status, created_at AS "createdAt",
                completed_at AS "completedAt", error_message AS "errorMessage"
         FROM jobs WHERE id = $1 AND user_id = $2`,
        [Number(jobId), Number(userId)],
      );
      const job = rows[0];
      if (!job) return null;
      const { rows: files } = await q(
        `SELECT id, original_name AS "originalName", status, rows, errors, warnings, readiness,
                error_message AS "errorMessage"
         FROM job_files WHERE job_id = $1 ORDER BY id`,
        [job.id],
      );
      job.files = files;
      return job;
    },
    async getJobById(jobId) {
      const { rows } = await q('SELECT * FROM jobs WHERE id = $1', [Number(jobId)]);
      return rows[0] ?? null;
    },
    async getRawFiles(jobId) {
      const { rows } = await q('SELECT * FROM job_files WHERE job_id = $1 ORDER BY id', [Number(jobId)]);
      return rows;
    },
    async getFileForUser(jobId, fileId, userId) {
      const { rows } = await q(
        `SELECT f.* FROM job_files f JOIN jobs j ON j.id = f.job_id
         WHERE f.id = $1 AND f.job_id = $2 AND j.user_id = $3`,
        [Number(fileId), Number(jobId), Number(userId)],
      );
      return rows[0] ?? null;
    },
    async saveFileResult(fileId, result) {
      await q(
        `UPDATE job_files SET status = $1, rows = $2, errors = $3, warnings = $4, readiness = $5,
                corrected_file = $6, report_file = $7, error_message = $8
         WHERE id = $9`,
        [
          result.status,
          result.rows,
          result.errors,
          result.warnings,
          result.readiness,
          result.correctedFile ?? null,
          result.reportFile ?? null,
          result.errorMessage ?? null,
          Number(fileId),
        ],
      );
    },
    async saveJobStatus(jobId, status, completedAt, errorMessage) {
      await q(
        'UPDATE jobs SET status = $1, completed_at = $2, error_message = $3 WHERE id = $4',
        [status, completedAt ?? null, errorMessage ?? null, Number(jobId)],
      );
    },
    async expiredFiles(cutoffIso) {
      const { rows } = await q(
        `SELECT f.id, f.job_id AS "jobId", f.original_file, f.corrected_file, f.report_file
         FROM job_files f JOIN jobs j ON j.id = f.job_id
         WHERE j.created_at < $1
           AND (f.original_file IS NOT NULL OR f.corrected_file IS NOT NULL OR f.report_file IS NOT NULL)`,
        [cutoffIso],
      );
      return rows;
    },
    async clearStoredFiles(fileId) {
      await q(
        'UPDATE job_files SET original_file = NULL, corrected_file = NULL, report_file = NULL WHERE id = $1',
        [Number(fileId)],
      );
    },

    async ensureSchema() {},
    async close() {
      await pool.end();
    },
  };
}

let cached = null;

export function getPostgresDb() {
  if (!cached) {
    const connectionString = process.env.DATABASE_URL
      || process.env.POSTGRES_URL
      || process.env.POSTGRES_PRISMA_URL;
    cached = createPostgresDb(connectionString).catch((err) => {
      cached = null;
      throw err;
    });
  }
  return cached;
}

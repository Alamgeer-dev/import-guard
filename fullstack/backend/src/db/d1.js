/* Cloudflare Workers database driver: D1 (SQLite-compatible, HTTP-backed).
 * `d1` is the D1Database binding from the Worker environment.
 *
 * The schema is also provided as a Wrangler migration in ../migrations so it
 * can be applied with `wrangler d1 migrations apply`. `ensureSchema` keeps a
 * fresh database usable even when migrations were not run.
 */

const SCHEMA = `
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

  CREATE TABLE IF NOT EXISTS file_blobs (
    id             TEXT PRIMARY KEY,
    content_type   TEXT,
    size           INTEGER NOT NULL DEFAULT 0,
    created_at     TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS file_chunks (
    blob_id        TEXT NOT NULL,
    seq            INTEGER NOT NULL,
    data           BLOB NOT NULL,
    PRIMARY KEY (blob_id, seq)
  );

  CREATE INDEX IF NOT EXISTS idx_file_chunks_blob ON file_chunks(blob_id);
`;

const now = () => new Date().toISOString();
const normalizeEmail = (email) => String(email || '').trim().toLowerCase();

let schemaReady = null;

export function createD1Db(d1) {
  if (!d1) throw new Error('D1 binding "DB" is not configured.');

  const first = (sql, params = []) => d1.prepare(sql).bind(...params).first();
  const all = async (sql, params = []) => {
    const result = await d1.prepare(sql).bind(...params).all();
    return result?.results ?? [];
  };
  const run = (sql, params = []) => d1.prepare(sql).bind(...params).run();

  async function ensureSchema() {
    if (!schemaReady) {
      schemaReady = (async () => {
        try {
          // D1's exec() splits on newlines, so apply each statement through
          // batch() instead. The schema has no embedded semicolons.
          const statements = SCHEMA.split(';').map((s) => s.trim()).filter(Boolean);
          await d1.batch(statements.map((sql) => d1.prepare(sql)));
        } catch (err) {
          // If the migration was already applied with a newer schema this can
          // fail on older D1 builds; table existence is what matters.
          console.warn('D1 ensureSchema warning:', err?.message || err);
        }
      })();
    }
    return schemaReady;
  }

  async function ready() {
    await ensureSchema();
  }

  return {
    driver: 'd1',
    ensureSchema,

    async findUserByEmail(email) {
      await ready();
      return (await first('SELECT * FROM users WHERE email = ?', [normalizeEmail(email)])) ?? null;
    },
    async findUserById(id) {
      await ready();
      return (await first('SELECT * FROM users WHERE id = ?', [Number(id)])) ?? null;
    },
    async createUser({ email, passwordHash, passwordSalt }) {
      await ready();
      const info = await run(
        'INSERT INTO users (email, password_hash, password_salt, plan, created_at) VALUES (?, ?, ?, ?, ?)',
        [normalizeEmail(email), passwordHash, passwordSalt, 'Free', now()],
      );
      return first('SELECT * FROM users WHERE id = ?', [Number(info.meta.last_row_id)]);
    },

    async createJob(userId, platform) {
      await ready();
      const info = await run(
        'INSERT INTO jobs (user_id, platform, status, created_at) VALUES (?, ?, ?, ?)',
        [Number(userId), platform || 'generic', 'Queued', now()],
      );
      return { id: Number(info.meta.last_row_id) };
    },
    async addJobFile(jobId, originalName) {
      await ready();
      const info = await run(
        'INSERT INTO job_files (job_id, original_name, status) VALUES (?, ?, ?)',
        [Number(jobId), String(originalName).slice(0, 255), 'Queued'],
      );
      return Number(info.meta.last_row_id);
    },
    async setOriginalRef(fileId, ref) {
      await ready();
      await run('UPDATE job_files SET original_file = ? WHERE id = ?', [ref ?? null, Number(fileId)]);
    },
    async listJobs(userId) {
      await ready();
      const jobs = await all(
        `SELECT id, platform, status, created_at AS createdAt, completed_at AS completedAt, error_message AS errorMessage
         FROM jobs WHERE user_id = ? ORDER BY id DESC LIMIT 50`,
        [Number(userId)],
      );
      for (const job of jobs) {
        job.files = await all(
          `SELECT id, original_name AS originalName, status, rows, errors, warnings, readiness,
                  error_message AS errorMessage
           FROM job_files WHERE job_id = ? ORDER BY id`,
          [job.id],
        );
      }
      return jobs;
    },
    async getJobForUser(jobId, userId) {
      await ready();
      const job = await first(
        `SELECT id, platform, status, created_at AS createdAt, completed_at AS completedAt, error_message AS errorMessage
         FROM jobs WHERE id = ? AND user_id = ?`,
        [Number(jobId), Number(userId)],
      );
      if (!job) return null;
      job.files = await all(
        `SELECT id, original_name AS originalName, status, rows, errors, warnings, readiness,
                error_message AS errorMessage
         FROM job_files WHERE job_id = ? ORDER BY id`,
        [job.id],
      );
      return job;
    },
    async getJobById(jobId) {
      await ready();
      return (await first('SELECT * FROM jobs WHERE id = ?', [Number(jobId)])) ?? null;
    },
    async getRawFiles(jobId) {
      await ready();
      return all('SELECT * FROM job_files WHERE job_id = ? ORDER BY id', [Number(jobId)]);
    },
    async getFileForUser(jobId, fileId, userId) {
      await ready();
      return (await first(
        `SELECT f.* FROM job_files f JOIN jobs j ON j.id = f.job_id
         WHERE f.id = ? AND f.job_id = ? AND j.user_id = ?`,
        [Number(fileId), Number(jobId), Number(userId)],
      )) ?? null;
    },
    async saveFileResult(fileId, result) {
      await ready();
      await run(
        `UPDATE job_files SET status = ?, rows = ?, errors = ?, warnings = ?, readiness = ?,
                corrected_file = ?, report_file = ?, error_message = ?
         WHERE id = ?`,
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
      await ready();
      await run(
        'UPDATE jobs SET status = ?, completed_at = ?, error_message = ? WHERE id = ?',
        [status, completedAt ?? null, errorMessage ?? null, Number(jobId)],
      );
    },
    async expiredFiles(cutoffIso) {
      await ready();
      return all(
        `SELECT f.id, f.job_id AS jobId, f.original_file, f.corrected_file, f.report_file
         FROM job_files f JOIN jobs j ON j.id = f.job_id
         WHERE j.created_at < ?
           AND (f.original_file IS NOT NULL OR f.corrected_file IS NOT NULL OR f.report_file IS NOT NULL)`,
        [cutoffIso],
      );
    },
    async clearStoredFiles(fileId) {
      await ready();
      await run(
        'UPDATE job_files SET original_file = NULL, corrected_file = NULL, report_file = NULL WHERE id = ?',
        [Number(fileId)],
      );
    },

    /* Aggregated admin view. Account emails are returned; file contents are not. */
    async adminOverview() {
      await ready();
      const totals = await first(`SELECT
        (SELECT COUNT(*) FROM users) AS users,
        (SELECT COUNT(*) FROM jobs) AS jobs,
        (SELECT COUNT(*) FROM job_files) AS files,
        (SELECT COALESCE(SUM(rows), 0) FROM job_files) AS rowsProcessed,
        (SELECT COALESCE(SUM(errors), 0) FROM job_files) AS errors,
        (SELECT COALESCE(SUM(warnings), 0) FROM job_files) AS warnings,
        (SELECT COUNT(*) FROM jobs WHERE status = 'Completed') AS completed,
        (SELECT COUNT(*) FROM jobs WHERE status = 'Failed') AS failed,
        (SELECT COUNT(*) FROM jobs WHERE status IN ('Queued', 'Running')) AS active`);
      const platformCounts = await all(
        'SELECT platform, COUNT(*) AS count FROM jobs GROUP BY platform ORDER BY count DESC',
      );
      const recentUsers = await all(`SELECT u.id, u.email, u.plan, u.created_at AS createdAt,
          (SELECT COUNT(*) FROM jobs j WHERE j.user_id = u.id) AS jobs
        FROM users u ORDER BY u.id DESC LIMIT 12`);
      const recentJobs = await all(`SELECT j.id, j.platform, j.status, j.created_at AS createdAt,
          u.email AS userEmail,
          (SELECT COUNT(*) FROM job_files f WHERE f.job_id = j.id) AS files,
          (SELECT COALESCE(SUM(f.rows), 0) FROM job_files f WHERE f.job_id = j.id) AS rowsProcessed,
          (SELECT COALESCE(SUM(f.errors), 0) FROM job_files f WHERE f.job_id = j.id) AS errors,
          (SELECT COALESCE(SUM(f.warnings), 0) FROM job_files f WHERE f.job_id = j.id) AS warnings
        FROM jobs j LEFT JOIN users u ON u.id = j.user_id
        ORDER BY j.id DESC LIMIT 20`);
      return { totals, platformCounts, recentUsers, recentJobs };
    },

    async close() {},
  };
}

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

  CREATE TABLE IF NOT EXISTS page_views (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    path          TEXT NOT NULL,
    referrer_host TEXT,
    country       TEXT,
    device        TEXT,
    browser       TEXT,
    visitor       TEXT,
    created_at    TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_page_views_created ON page_views(created_at);
  CREATE INDEX IF NOT EXISTS idx_page_views_path ON page_views(path);

  CREATE TABLE IF NOT EXISTS tool_events (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    tool       TEXT NOT NULL,
    platform   TEXT,
    rows       INTEGER NOT NULL DEFAULT 0,
    errors     INTEGER NOT NULL DEFAULT 0,
    warnings   INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_tool_events_created ON tool_events(created_at);

  CREATE TABLE IF NOT EXISTS user_flags (
    user_id    INTEGER PRIMARY KEY,
    disabled   INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS site_settings (
    key        TEXT PRIMARY KEY,
    value      TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS admin_audit (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    admin_email TEXT NOT NULL,
    action      TEXT NOT NULL,
    target      TEXT,
    detail      TEXT,
    created_at  TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_admin_audit_created ON admin_audit(created_at);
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

  async function trafficSeries(days) {
    const start = new Date();
    start.setUTCHours(0, 0, 0, 0);
    start.setUTCDate(start.getUTCDate() - (days - 1));
    const since = start.toISOString();
    const prevSince = new Date(start.getTime() - days * 86400000).toISOString();
    const today = new Date();
    today.setUTCHours(0, 0, 0, 0);
    const todaySince = today.toISOString();

    const summary = await first(
      `SELECT
        (SELECT COUNT(*) FROM page_views WHERE created_at >= ?) AS views,
        (SELECT COUNT(DISTINCT visitor) FROM page_views WHERE created_at >= ?) AS visitors,
        (SELECT COUNT(*) FROM page_views WHERE created_at >= ? AND created_at < ?) AS prevViews,
        (SELECT COUNT(DISTINCT visitor) FROM page_views WHERE created_at >= ? AND created_at < ?) AS prevVisitors,
        (SELECT COUNT(*) FROM page_views WHERE created_at >= ?) AS todayViews,
        (SELECT COUNT(DISTINCT visitor) FROM page_views WHERE created_at >= ?) AS todayVisitors`,
      [since, since, prevSince, since, prevSince, since, todaySince, todaySince],
    );

    const rows = await all(
      `SELECT substr(created_at, 1, 10) AS date, COUNT(*) AS views,
              COUNT(DISTINCT visitor) AS visitors
       FROM page_views WHERE created_at >= ? GROUP BY date ORDER BY date`,
      [since],
    );
    const byDate = new Map(rows.map((row) => [row.date, row]));
    const series = [];
    for (let i = 0; i < days; i += 1) {
      const date = new Date(start.getTime() + i * 86400000).toISOString().slice(0, 10);
      const row = byDate.get(date);
      series.push({
        date,
        views: Number(row?.views || 0),
        visitors: Number(row?.visitors || 0),
      });
    }

    return {
      days,
      since,
      views: Number(summary?.views || 0),
      visitors: Number(summary?.visitors || 0),
      prevViews: Number(summary?.prevViews || 0),
      prevVisitors: Number(summary?.prevVisitors || 0),
      todayViews: Number(summary?.todayViews || 0),
      todayVisitors: Number(summary?.todayVisitors || 0),
      series,
    };
  }

  async function settingsMap() {
    const rows = await all('SELECT key, value FROM site_settings');
    const out = {};
    for (const row of rows) out[row.key] = row.value;
    return out;
  }

  return {
    driver: 'd1',
    ensureSchema,

    async findUserByEmail(email) {
      await ready();
      return (await first(
        `SELECT u.*, COALESCE(f.disabled, 0) AS disabled
         FROM users u LEFT JOIN user_flags f ON f.user_id = u.id
         WHERE u.email = ?`,
        [normalizeEmail(email)],
      )) ?? null;
    },
    async findUserById(id) {
      await ready();
      return (await first(
        `SELECT u.*, COALESCE(f.disabled, 0) AS disabled
         FROM users u LEFT JOIN user_flags f ON f.user_id = u.id
         WHERE u.id = ?`,
        [Number(id)],
      )) ?? null;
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

    /* ---------------- analytics ---------------- */

    async recordPageView({ path, referrerHost, country, device, browser, visitor }) {
      await ready();
      await run(
        `INSERT INTO page_views (path, referrer_host, country, device, browser, visitor, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          String(path).slice(0, 200),
          referrerHost ? String(referrerHost).slice(0, 120) : null,
          country ? String(country).slice(0, 8) : null,
          device ? String(device).slice(0, 16) : null,
          browser ? String(browser).slice(0, 24) : null,
          visitor ? String(visitor).slice(0, 32) : null,
          now(),
        ],
      );
    },
    async recordToolEvent({ tool, platform, rows = 0, errors = 0, warnings = 0 }) {
      await ready();
      await run(
        `INSERT INTO tool_events (tool, platform, rows, errors, warnings, created_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [
          String(tool).slice(0, 32),
          platform ? String(platform).slice(0, 32) : null,
          Number(rows) || 0,
          Number(errors) || 0,
          Number(warnings) || 0,
          now(),
        ],
      );
    },
    async deleteOldAnalytics(cutoffIso) {
      await ready();
      await run('DELETE FROM page_views WHERE created_at < ?', [cutoffIso]);
      await run('DELETE FROM tool_events WHERE created_at < ?', [cutoffIso]);
      await run('DELETE FROM admin_audit WHERE created_at < ?', [cutoffIso]);
    },

    /* Aggregated admin view. Account emails are returned; file contents are not. */
    async adminOverview() {
      await ready();
      const since7 = new Date(Date.now() - 7 * 86400000).toISOString();
      const totals = await first(`SELECT
        (SELECT COUNT(*) FROM users) AS users,
        (SELECT COUNT(*) FROM users WHERE plan = 'Pro') AS proUsers,
        (SELECT COUNT(*) FROM user_flags WHERE disabled = 1) AS suspendedUsers,
        (SELECT COUNT(*) FROM users WHERE created_at >= ?) AS newUsers,
        (SELECT COUNT(*) FROM jobs) AS jobs,
        (SELECT COUNT(*) FROM job_files) AS files,
        (SELECT COALESCE(SUM(rows), 0) FROM job_files) AS rowsProcessed,
        (SELECT COALESCE(SUM(errors), 0) FROM job_files) AS errors,
        (SELECT COALESCE(SUM(warnings), 0) FROM job_files) AS warnings,
        (SELECT COUNT(*) FROM jobs WHERE status = 'Completed') AS completed,
        (SELECT COUNT(*) FROM jobs WHERE status = 'Failed') AS failed,
        (SELECT COUNT(*) FROM jobs WHERE status IN ('Queued', 'Running')) AS active,
        (SELECT COUNT(*) FROM tool_events) AS toolCalls,
        (SELECT COUNT(*) FROM page_views) AS pageViews,
        (SELECT COUNT(DISTINCT visitor) FROM page_views) AS visitors,
        (SELECT COALESCE(SUM(size), 0) FROM file_blobs) AS storageBytes`,
      [since7]);
      const traffic = await trafficSeries(14);
      const platformCounts = await all(
        'SELECT platform, COUNT(*) AS count FROM jobs GROUP BY platform ORDER BY count DESC',
      );
      const recentUsers = await all(`SELECT u.id, u.email, u.plan,
          COALESCE(f.disabled, 0) AS disabled, u.created_at AS createdAt,
          (SELECT COUNT(*) FROM jobs j WHERE j.user_id = u.id) AS jobs
        FROM users u LEFT JOIN user_flags f ON f.user_id = u.id
        ORDER BY u.id DESC LIMIT 10`);
      const recentJobs = await all(`SELECT j.id, j.user_id AS userId, j.platform, j.status,
          j.created_at AS createdAt, u.email AS userEmail,
          (SELECT COUNT(*) FROM job_files f WHERE f.job_id = j.id) AS files,
          (SELECT COALESCE(SUM(f.rows), 0) FROM job_files f WHERE f.job_id = j.id) AS rowsProcessed,
          (SELECT COALESCE(SUM(f.errors), 0) FROM job_files f WHERE f.job_id = j.id) AS errors,
          (SELECT COALESCE(SUM(f.warnings), 0) FROM job_files f WHERE f.job_id = j.id) AS warnings
        FROM jobs j LEFT JOIN users u ON u.id = j.user_id
        ORDER BY j.id DESC LIMIT 10`);
      const audit = await all(
        `SELECT id, admin_email AS adminEmail, action, target, detail, created_at AS createdAt
         FROM admin_audit ORDER BY id DESC LIMIT 6`,
      );
      const settings = await settingsMap();
      return { totals, traffic, platformCounts, recentUsers, recentJobs, audit, settings };
    },

    async adminAnalytics(days) {
      await ready();
      const range = Math.min(365, Math.max(1, Number(days) || 30));
      const traffic = await trafficSeries(range);
      const since = traffic.since;

      const topPages = await all(
        `SELECT path, COUNT(*) AS views, COUNT(DISTINCT visitor) AS visitors
         FROM page_views WHERE created_at >= ? GROUP BY path ORDER BY views DESC LIMIT 12`,
        [since],
      );
      const referrers = await all(
        `SELECT CASE WHEN referrer_host IS NULL OR referrer_host = '' THEN 'Direct' ELSE referrer_host END AS source,
                COUNT(*) AS views
         FROM page_views WHERE created_at >= ? GROUP BY source ORDER BY views DESC LIMIT 10`,
        [since],
      );
      const countries = await all(
        `SELECT COALESCE(NULLIF(country, ''), 'Unknown') AS country, COUNT(*) AS views
         FROM page_views WHERE created_at >= ? GROUP BY country ORDER BY views DESC LIMIT 10`,
        [since],
      );
      const devices = await all(
        `SELECT COALESCE(NULLIF(device, ''), 'Unknown') AS device, COUNT(*) AS views
         FROM page_views WHERE created_at >= ? GROUP BY device ORDER BY views DESC LIMIT 6`,
        [since],
      );
      const browsers = await all(
        `SELECT COALESCE(NULLIF(browser, ''), 'Unknown') AS browser, COUNT(*) AS views
         FROM page_views WHERE created_at >= ? GROUP BY browser ORDER BY views DESC LIMIT 8`,
        [since],
      );
      const tools = await all(
        `SELECT tool, COUNT(*) AS calls, COALESCE(SUM(rows), 0) AS rows,
                COALESCE(SUM(errors), 0) AS errors, COALESCE(SUM(warnings), 0) AS warnings
         FROM tool_events WHERE created_at >= ? GROUP BY tool ORDER BY calls DESC`,
        [since],
      );
      const funnel = await first(
        `SELECT
          (SELECT COUNT(*) FROM users WHERE created_at >= ?) AS signups,
          (SELECT COUNT(*) FROM jobs WHERE created_at >= ?) AS jobs,
          (SELECT COUNT(*) FROM tool_events WHERE created_at >= ?) AS toolCalls`,
        [since, since, since],
      );

      return { days: range, traffic, topPages, referrers, countries, devices, browsers, tools, funnel };
    },

    /* ---------------- users ---------------- */

    async adminListUsers(search = '', limit = 100) {
      await ready();
      const term = String(search || '').trim().toLowerCase();
      const like = `%${term}%`;
      return all(
        `SELECT u.id, u.email, u.plan, COALESCE(f.disabled, 0) AS disabled,
                u.created_at AS createdAt,
                (SELECT COUNT(*) FROM jobs j WHERE j.user_id = u.id) AS jobs,
                (SELECT MAX(j.created_at) FROM jobs j WHERE j.user_id = u.id) AS lastJobAt
         FROM users u LEFT JOIN user_flags f ON f.user_id = u.id
         WHERE (? = '' OR lower(u.email) LIKE ?)
         ORDER BY u.id DESC LIMIT ?`,
        [term, like, Math.min(500, Math.max(1, Number(limit) || 100))],
      );
    },
    async adminSetUserPlan(userId, plan) {
      await ready();
      await run('UPDATE users SET plan = ? WHERE id = ?', [plan, Number(userId)]);
    },
    async adminSetUserDisabled(userId, disabled) {
      await ready();
      await run(
        `INSERT INTO user_flags (user_id, disabled, updated_at) VALUES (?, ?, ?)
         ON CONFLICT(user_id) DO UPDATE SET disabled = excluded.disabled, updated_at = excluded.updated_at`,
        [Number(userId), disabled ? 1 : 0, now()],
      );
    },
    async adminUserStorageRefs(userId) {
      await ready();
      return all(
        `SELECT f.original_file, f.corrected_file, f.report_file
         FROM job_files f JOIN jobs j ON j.id = f.job_id WHERE j.user_id = ?`,
        [Number(userId)],
      );
    },
    async adminDeleteUser(userId) {
      await ready();
      const id = Number(userId);
      await d1.batch([
        d1.prepare('DELETE FROM job_files WHERE job_id IN (SELECT id FROM jobs WHERE user_id = ?)').bind(id),
        d1.prepare('DELETE FROM jobs WHERE user_id = ?').bind(id),
        d1.prepare('DELETE FROM user_flags WHERE user_id = ?').bind(id),
        d1.prepare('DELETE FROM users WHERE id = ?').bind(id),
      ]);
    },

    /* ---------------- jobs ---------------- */

    async adminListJobs(status = '', limit = 100) {
      await ready();
      return all(
        `SELECT j.id, j.user_id AS userId, j.platform, j.status, j.created_at AS createdAt,
                j.completed_at AS completedAt, j.error_message AS errorMessage, u.email AS userEmail,
                (SELECT COUNT(*) FROM job_files f WHERE f.job_id = j.id) AS files,
                (SELECT COALESCE(SUM(f.rows), 0) FROM job_files f WHERE f.job_id = j.id) AS rowsProcessed,
                (SELECT COALESCE(SUM(f.errors), 0) FROM job_files f WHERE f.job_id = j.id) AS errors,
                (SELECT COALESCE(SUM(f.warnings), 0) FROM job_files f WHERE f.job_id = j.id) AS warnings
         FROM jobs j LEFT JOIN users u ON u.id = j.user_id
         WHERE (? = '' OR j.status = ?)
         ORDER BY j.id DESC LIMIT ?`,
        [status, status, Math.min(500, Math.max(1, Number(limit) || 100))],
      );
    },
    async adminJobStorageRefs(jobId) {
      await ready();
      return all(
        'SELECT original_file, corrected_file, report_file FROM job_files WHERE job_id = ?',
        [Number(jobId)],
      );
    },
    async adminResetJob(jobId) {
      await ready();
      const id = Number(jobId);
      await d1.batch([
        d1.prepare(
          `UPDATE jobs SET status = 'Queued', completed_at = NULL, error_message = NULL WHERE id = ?`,
        ).bind(id),
        d1.prepare(
          `UPDATE job_files SET status = 'Queued', rows = 0, errors = 0, warnings = 0, readiness = 0,
                  corrected_file = NULL, report_file = NULL, error_message = NULL WHERE job_id = ?`,
        ).bind(id),
      ]);
    },
    async adminDeleteJob(jobId) {
      await ready();
      const id = Number(jobId);
      await d1.batch([
        d1.prepare('DELETE FROM job_files WHERE job_id = ?').bind(id),
        d1.prepare('DELETE FROM jobs WHERE id = ?').bind(id),
      ]);
    },

    /* ---------------- settings + audit ---------------- */

    async adminGetSettings() {
      await ready();
      return settingsMap();
    },
    async adminSaveSettings(settings) {
      await ready();
      const stamp = now();
      const statements = Object.entries(settings).map(([key, value]) =>
        d1.prepare(
          `INSERT INTO site_settings (key, value, updated_at) VALUES (?, ?, ?)
           ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
        ).bind(String(key), String(value), stamp),
      );
      if (statements.length) await d1.batch(statements);
    },
    async adminAudit(limit = 50) {
      await ready();
      return all(
        `SELECT id, admin_email AS adminEmail, action, target, detail, created_at AS createdAt
         FROM admin_audit ORDER BY id DESC LIMIT ?`,
        [Math.min(200, Math.max(1, Number(limit) || 50))],
      );
    },
    async recordAdminAudit({ adminEmail, action, target, detail }) {
      await ready();
      await run(
        `INSERT INTO admin_audit (admin_email, action, target, detail, created_at)
         VALUES (?, ?, ?, ?, ?)`,
        [
          String(adminEmail || ''),
          String(action || '').slice(0, 64),
          target ? String(target).slice(0, 200) : null,
          detail ? String(detail).slice(0, 500) : null,
          now(),
        ],
      );
    },

    async close() {},
  };
}

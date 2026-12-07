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
    findUserByEmail: db.prepare(`
      SELECT u.*, COALESCE(f.disabled, 0) AS disabled
      FROM users u LEFT JOIN user_flags f ON f.user_id = u.id WHERE u.email = ?
    `),
    findUserById: db.prepare(`
      SELECT u.*, COALESCE(f.disabled, 0) AS disabled
      FROM users u LEFT JOIN user_flags f ON f.user_id = u.id WHERE u.id = ?
    `),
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

  function trafficSeries(days) {
    const start = new Date();
    start.setUTCHours(0, 0, 0, 0);
    start.setUTCDate(start.getUTCDate() - (days - 1));
    const since = start.toISOString();
    const prevSince = new Date(start.getTime() - days * 86400000).toISOString();
    const today = new Date();
    today.setUTCHours(0, 0, 0, 0);
    const todaySince = today.toISOString();

    const summary = db.prepare(`
      SELECT
        (SELECT COUNT(*) FROM page_views WHERE created_at >= ?) AS views,
        (SELECT COUNT(DISTINCT visitor) FROM page_views WHERE created_at >= ?) AS visitors,
        (SELECT COUNT(*) FROM page_views WHERE created_at >= ? AND created_at < ?) AS prevViews,
        (SELECT COUNT(DISTINCT visitor) FROM page_views WHERE created_at >= ? AND created_at < ?) AS prevVisitors,
        (SELECT COUNT(*) FROM page_views WHERE created_at >= ?) AS todayViews,
        (SELECT COUNT(DISTINCT visitor) FROM page_views WHERE created_at >= ?) AS todayVisitors
    `).get(since, since, prevSince, since, prevSince, since, todaySince, todaySince);

    const rows = db.prepare(`
      SELECT substr(created_at, 1, 10) AS date, COUNT(*) AS views,
             COUNT(DISTINCT visitor) AS visitors
      FROM page_views WHERE created_at >= ? GROUP BY date ORDER BY date
    `).all(since);
    const byDate = new Map(rows.map((row) => [row.date, row]));
    const series = [];
    for (let i = 0; i < days; i += 1) {
      const date = new Date(start.getTime() + i * 86400000).toISOString().slice(0, 10);
      const row = byDate.get(date);
      series.push({ date, views: Number(row?.views || 0), visitors: Number(row?.visitors || 0) });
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

  function settingsMap() {
    const rows = db.prepare('SELECT key, value FROM site_settings').all();
    const out = {};
    for (const row of rows) out[row.key] = row.value;
    return out;
  }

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

    async recordPageView({ path, referrerHost, country, device, browser, visitor }) {
      db.prepare(`
        INSERT INTO page_views (path, referrer_host, country, device, browser, visitor, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(
        String(path).slice(0, 200),
        referrerHost ? String(referrerHost).slice(0, 120) : null,
        country ? String(country).slice(0, 8) : null,
        device ? String(device).slice(0, 16) : null,
        browser ? String(browser).slice(0, 24) : null,
        visitor ? String(visitor).slice(0, 32) : null,
        now(),
      );
    },
    async recordToolEvent({ tool, platform, rows = 0, errors = 0, warnings = 0 }) {
      db.prepare(`
        INSERT INTO tool_events (tool, platform, rows, errors, warnings, created_at)
        VALUES (?, ?, ?, ?, ?, ?)
      `).run(
        String(tool).slice(0, 32),
        platform ? String(platform).slice(0, 32) : null,
        Number(rows) || 0,
        Number(errors) || 0,
        Number(warnings) || 0,
        now(),
      );
    },
    async deleteOldAnalytics(cutoffIso) {
      db.prepare('DELETE FROM page_views WHERE created_at < ?').run(cutoffIso);
      db.prepare('DELETE FROM tool_events WHERE created_at < ?').run(cutoffIso);
      db.prepare('DELETE FROM admin_audit WHERE created_at < ?').run(cutoffIso);
    },

    async adminOverview() {
      const since7 = new Date(Date.now() - 7 * 86400000).toISOString();
      const totals = db.prepare(`SELECT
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
        (SELECT COALESCE(SUM(size), 0) FROM file_blobs) AS storageBytes
      `).get(since7);

      return {
        totals,
        traffic: trafficSeries(14),
        platformCounts: db.prepare(
          'SELECT platform, COUNT(*) AS count FROM jobs GROUP BY platform ORDER BY count DESC',
        ).all(),
        recentUsers: db.prepare(`
          SELECT u.id, u.email, u.plan, COALESCE(f.disabled, 0) AS disabled, u.created_at AS createdAt,
            (SELECT COUNT(*) FROM jobs j WHERE j.user_id = u.id) AS jobs
          FROM users u LEFT JOIN user_flags f ON f.user_id = u.id
          ORDER BY u.id DESC LIMIT 10
        `).all(),
        recentJobs: db.prepare(`
          SELECT j.id, j.user_id AS userId, j.platform, j.status, j.created_at AS createdAt,
            u.email AS userEmail,
            (SELECT COUNT(*) FROM job_files f WHERE f.job_id = j.id) AS files,
            (SELECT COALESCE(SUM(f.rows), 0) FROM job_files f WHERE f.job_id = j.id) AS rowsProcessed,
            (SELECT COALESCE(SUM(f.errors), 0) FROM job_files f WHERE f.job_id = j.id) AS errors,
            (SELECT COALESCE(SUM(f.warnings), 0) FROM job_files f WHERE f.job_id = j.id) AS warnings
          FROM jobs j LEFT JOIN users u ON u.id = j.user_id
          ORDER BY j.id DESC LIMIT 10
        `).all(),
        audit: db.prepare(`
          SELECT id, admin_email AS adminEmail, action, target, detail, created_at AS createdAt
          FROM admin_audit ORDER BY id DESC LIMIT 6
        `).all(),
        settings: settingsMap(),
      };
    },

    async adminAnalytics(days) {
      const range = Math.min(365, Math.max(1, Number(days) || 30));
      const traffic = trafficSeries(range);
      const since = traffic.since;
      return {
        days: range,
        traffic,
        topPages: db.prepare(`
          SELECT path, COUNT(*) AS views, COUNT(DISTINCT visitor) AS visitors
          FROM page_views WHERE created_at >= ? GROUP BY path ORDER BY views DESC LIMIT 12
        `).all(since),
        referrers: db.prepare(`
          SELECT CASE WHEN referrer_host IS NULL OR referrer_host = '' THEN 'Direct' ELSE referrer_host END AS source,
                 COUNT(*) AS views
          FROM page_views WHERE created_at >= ? GROUP BY source ORDER BY views DESC LIMIT 10
        `).all(since),
        countries: db.prepare(`
          SELECT COALESCE(NULLIF(country, ''), 'Unknown') AS country, COUNT(*) AS views
          FROM page_views WHERE created_at >= ? GROUP BY country ORDER BY views DESC LIMIT 10
        `).all(since),
        devices: db.prepare(`
          SELECT COALESCE(NULLIF(device, ''), 'Unknown') AS device, COUNT(*) AS views
          FROM page_views WHERE created_at >= ? GROUP BY device ORDER BY views DESC LIMIT 6
        `).all(since),
        browsers: db.prepare(`
          SELECT COALESCE(NULLIF(browser, ''), 'Unknown') AS browser, COUNT(*) AS views
          FROM page_views WHERE created_at >= ? GROUP BY browser ORDER BY views DESC LIMIT 8
        `).all(since),
        tools: db.prepare(`
          SELECT tool, COUNT(*) AS calls, COALESCE(SUM(rows), 0) AS rows,
                 COALESCE(SUM(errors), 0) AS errors, COALESCE(SUM(warnings), 0) AS warnings
          FROM tool_events WHERE created_at >= ? GROUP BY tool ORDER BY calls DESC
        `).all(since),
        funnel: db.prepare(`
          SELECT
            (SELECT COUNT(*) FROM users WHERE created_at >= ?) AS signups,
            (SELECT COUNT(*) FROM jobs WHERE created_at >= ?) AS jobs,
            (SELECT COUNT(*) FROM tool_events WHERE created_at >= ?) AS toolCalls
        `).get(since, since, since),
      };
    },

    async adminListUsers(search = '', limit = 100) {
      const term = String(search || '').trim().toLowerCase();
      const like = `%${term}%`;
      return db.prepare(`
        SELECT u.id, u.email, u.plan, COALESCE(f.disabled, 0) AS disabled,
               u.created_at AS createdAt,
               (SELECT COUNT(*) FROM jobs j WHERE j.user_id = u.id) AS jobs,
               (SELECT MAX(j.created_at) FROM jobs j WHERE j.user_id = u.id) AS lastJobAt
        FROM users u LEFT JOIN user_flags f ON f.user_id = u.id
        WHERE (? = '' OR lower(u.email) LIKE ?)
        ORDER BY u.id DESC LIMIT ?
      `).all(term, like, Math.min(500, Math.max(1, Number(limit) || 100)));
    },
    async adminSetUserPlan(userId, plan) {
      db.prepare('UPDATE users SET plan = ? WHERE id = ?').run(plan, Number(userId));
    },
    async adminSetUserDisabled(userId, disabled) {
      db.prepare(`
        INSERT INTO user_flags (user_id, disabled, updated_at) VALUES (?, ?, ?)
        ON CONFLICT(user_id) DO UPDATE SET disabled = excluded.disabled, updated_at = excluded.updated_at
      `).run(Number(userId), disabled ? 1 : 0, now());
    },
    async adminUserStorageRefs(userId) {
      return db.prepare(`
        SELECT f.original_file, f.corrected_file, f.report_file
        FROM job_files f JOIN jobs j ON j.id = f.job_id WHERE j.user_id = ?
      `).all(Number(userId));
    },
    async adminDeleteUser(userId) {
      const id = Number(userId);
      db.prepare('DELETE FROM job_files WHERE job_id IN (SELECT id FROM jobs WHERE user_id = ?)').run(id);
      db.prepare('DELETE FROM jobs WHERE user_id = ?').run(id);
      db.prepare('DELETE FROM user_flags WHERE user_id = ?').run(id);
      db.prepare('DELETE FROM users WHERE id = ?').run(id);
    },

    async adminListJobs(status = '', limit = 100) {
      return db.prepare(`
        SELECT j.id, j.user_id AS userId, j.platform, j.status, j.created_at AS createdAt,
               j.completed_at AS completedAt, j.error_message AS errorMessage, u.email AS userEmail,
               (SELECT COUNT(*) FROM job_files f WHERE f.job_id = j.id) AS files,
               (SELECT COALESCE(SUM(f.rows), 0) FROM job_files f WHERE f.job_id = j.id) AS rowsProcessed,
               (SELECT COALESCE(SUM(f.errors), 0) FROM job_files f WHERE f.job_id = j.id) AS errors,
               (SELECT COALESCE(SUM(f.warnings), 0) FROM job_files f WHERE f.job_id = j.id) AS warnings
        FROM jobs j LEFT JOIN users u ON u.id = j.user_id
        WHERE (? = '' OR j.status = ?)
        ORDER BY j.id DESC LIMIT ?
      `).all(status, status, Math.min(500, Math.max(1, Number(limit) || 100)));
    },
    async adminJobStorageRefs(jobId) {
      return db.prepare(
        'SELECT original_file, corrected_file, report_file FROM job_files WHERE job_id = ?',
      ).all(Number(jobId));
    },
    async adminResetJob(jobId) {
      const id = Number(jobId);
      db.prepare(
        `UPDATE jobs SET status = 'Queued', completed_at = NULL, error_message = NULL WHERE id = ?`,
      ).run(id);
      db.prepare(`
        UPDATE job_files SET status = 'Queued', rows = 0, errors = 0, warnings = 0, readiness = 0,
          corrected_file = NULL, report_file = NULL, error_message = NULL WHERE job_id = ?
      `).run(id);
    },
    async adminDeleteJob(jobId) {
      const id = Number(jobId);
      db.prepare('DELETE FROM job_files WHERE job_id = ?').run(id);
      db.prepare('DELETE FROM jobs WHERE id = ?').run(id);
    },

    async adminGetSettings() {
      return settingsMap();
    },
    async adminSaveSettings(settings) {
      const stamp = now();
      const upsert = db.prepare(`
        INSERT INTO site_settings (key, value, updated_at) VALUES (?, ?, ?)
        ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at
      `);
      for (const [key, value] of Object.entries(settings)) {
        upsert.run(String(key), String(value), stamp);
      }
    },
    async adminAudit(limit = 50) {
      return db.prepare(`
        SELECT id, admin_email AS adminEmail, action, target, detail, created_at AS createdAt
        FROM admin_audit ORDER BY id DESC LIMIT ?
      `).all(Math.min(200, Math.max(1, Number(limit) || 50)));
    },
    async recordAdminAudit({ adminEmail, action, target, detail }) {
      db.prepare(`
        INSERT INTO admin_audit (admin_email, action, target, detail, created_at)
        VALUES (?, ?, ?, ?, ?)
      `).run(
        String(adminEmail || ''),
        String(action || '').slice(0, 64),
        target ? String(target).slice(0, 200) : null,
        detail ? String(detail).slice(0, 500) : null,
        now(),
      );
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

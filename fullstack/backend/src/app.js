/* ImportGuard API routes.
 *
 * `createApp` receives the platform-specific database and storage adapters so
 * the same routes, validation engine and auth run on local Node and
 * Cloudflare Workers.
 */
import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { bodyLimit } from 'hono/body-limit';

import {
  analyze,
  applyMapping,
  fixTypes,
  looksBinary,
  profileTypes,
  profiles,
  repairEncoding,
  suggestMapping,
  table,
  templates,
} from './engine.js';
import {
  hashPassword,
  normalizeEmail,
  requireAuth,
  signToken,
  validEmail,
  verifyPassword,
} from './auth.js';
import { runCleanup, runJob } from './process.js';
import { verifyGoogleIdToken } from './google.js';

const encoder = new TextEncoder();

const DEFAULTS = {
  jwtSecret: 'importguard-dev-secret-change-me',
  jwtExpiryDays: 7,
  googleClientId: '',
  anonTextLimit: 1_000_000,
  freeMaxFiles: 5,
  freeMaxBytes: 5_000_000,
  proMaxFiles: 50,
  proMaxBytes: 50_000_000,
  retentionHours: 24,
  adminEmails: '',
  analyticsRetentionDays: 180,
};

function normalizeConfig(config = {}) {
  const out = {};
  for (const [key, fallback] of Object.entries(DEFAULTS)) {
    const value = config[key];
    out[key] = typeof fallback === 'number'
      ? Number(value ?? fallback) || fallback
      : value || fallback;
  }
  return out;
}

const byteLength = (text) => encoder.encode(String(text ?? '')).length;

const SETTING_DEFAULTS = {
  announcement_enabled: '0',
  announcement_message: '',
  announcement_tone: 'info',
  maintenance_enabled: '0',
  maintenance_message: '',
};

const BOT_RE = /bot|crawler|spider|crawling|slurp|bingpreview|facebookexternalhit|headless|lighthouse|gtmetrix|uptime|curl|wget|python-requests|axios|postman/i;

function safeHost(value) {
  if (!value) return '';
  try {
    return new URL(String(value)).hostname.replace(/^www\./i, '').slice(0, 120);
  } catch {
    return '';
  }
}

function parseUserAgent(value) {
  const ua = String(value || '').toLowerCase();
  const device = /ipad|tablet|kindle|playbook|silk/.test(ua)
    ? 'tablet'
    : /mobile|android|iphone|ipod|windows phone/.test(ua)
      ? 'mobile'
      : 'desktop';
  let browser = 'Other';
  if (/edg\//.test(ua)) browser = 'Edge';
  else if (/opr\/|opera/.test(ua)) browser = 'Opera';
  else if (/chrome|crios/.test(ua)) browser = 'Chrome';
  else if (/firefox|fxios/.test(ua)) browser = 'Firefox';
  else if (/safari/.test(ua)) browser = 'Safari';
  return { device, browser };
}

async function visitorHash(value) {
  const digest = await globalThis.crypto.subtle.digest('SHA-256', encoder.encode(value));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, 24);
}

function settingsView(stored = {}) {
  const values = { ...SETTING_DEFAULTS, ...stored };
  return {
    values,
    announcement: {
      enabled: values.announcement_enabled === '1' && Boolean(values.announcement_message.trim()),
      message: values.announcement_message,
      tone: values.announcement_tone,
    },
    maintenance: {
      enabled: values.maintenance_enabled === '1' && Boolean(values.maintenance_message.trim()),
      message: values.maintenance_message,
    },
  };
}

function parseAdminEmails(value) {
  return new Set(
    String(value || '')
      .split(',')
      .map(normalizeEmail)
      .filter(Boolean),
  );
}

function baseName(name) {
  const clean = String(name || 'upload.csv').replace(/\\/g, '/');
  const file = clean.slice(clean.lastIndexOf('/') + 1) || 'upload.csv';
  const dot = file.lastIndexOf('.');
  return dot > 0 ? file.slice(0, dot) : file;
}

function stringifyCsv(headers, rows, delimiter = ',') {
  const escape = (v) => {
    const s = v == null ? '' : String(v);
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [headers, ...rows].map((r) => r.map(escape).join(delimiter)).join('\r\n');
}

async function readJson(c) {
  try {
    return await c.req.json();
  } catch {
    return null;
  }
}

export function createApp({ db, storage, config = {}, background } = {}) {
  const cfg = normalizeConfig(config);
  const authConfig = { secret: cfg.jwtSecret, expiryDays: cfg.jwtExpiryDays };
  const requireUser = requireAuth(authConfig);
  const requestLimit = Math.max(cfg.proMaxBytes, 60_000_000);

  // Admin access is opt-in: an empty allowlist disables /admin entirely.
  const adminEmails = parseAdminEmails(cfg.adminEmails);
  const isAdminEmail = (email) => adminEmails.has(normalizeEmail(email));
  const requireAdmin = async (c, next) => {
    const claims = c.get('user');
    if (!isAdminEmail(claims.email)) {
      return c.json({ message: 'This account does not have admin access.' }, 403);
    }
    await next();
  };

  /** Re-read the account so a suspension takes effect on existing tokens. */
  const requireActive = async (c, next) => {
    const claims = c.get('user');
    const user = await db.findUserById(claims.sub);
    if (!user) return c.json({ message: 'Please sign in again.' }, 401);
    if (Number(user.disabled)) {
      return c.json({ message: 'This account is suspended. Contact the site owner.' }, 403);
    }
    c.set('account', user);
    await next();
  };

  const schedule = typeof background === 'function'
    ? background
    : (promise) => { promise.catch((err) => console.error('Background task failed:', err)); };

  const trackTool = (event) => schedule(
    Promise.resolve().then(() => db.recordToolEvent(event)).catch(() => {}),
  );

  const app = new Hono();

  app.use('*', cors({
    // Bearer-token auth (no cookies), so reflecting the caller origin keeps
    // local development and the same-origin Worker deployment working without
    // a fixed allowlist.
    origin: (origin) => origin || '*',
    allowHeaders: ['Content-Type', 'Authorization'],
    allowMethods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
    maxAge: 86400,
  }));

  /* ---------------- health ---------------- */

  const health = (c) => c.json({
    service: 'ImportGuard API (Hono)',
    status: 'ok',
    storage: storage?.driver || 'unknown',
    database: db?.driver || 'unknown',
    endpoints: ['/api/auth', '/api/tools', '/api/jobs'],
  });

  app.get('/', health);
  app.get('/api', health);

  /* ---------------- public site config + analytics ---------------- */

  app.get('/api/site/config', async (c) => {
    return c.json(settingsView(await db.adminGetSettings()));
  });

  app.use('/api/analytics/*', bodyLimit({
    maxSize: 8192,
    onError: (c) => c.body(null, 204),
  }));

  app.post('/api/analytics/pageview', async (c) => {
    const body = await readJson(c);
    if (!body) return c.body(null, 204);

    const ua = c.req.header('user-agent') || '';
    if (!ua || BOT_RE.test(ua)) return c.body(null, 204);

    let path = String(body.path || '/').split(/[?#]/)[0];
    if (!path.startsWith('/')) path = `/${path}`;
    if (
      path.length > 200
      || path.startsWith('/admin')
      || path.startsWith('/api')
      || /\.[a-z0-9]+$/i.test(path)
    ) {
      return c.body(null, 204);
    }

    const cf = c.req.raw.cf || {};
    const ip = c.req.header('cf-connecting-ip')
      || (c.req.header('x-forwarded-for') || '').split(',')[0].trim()
      || '0.0.0.0';
    const country = cf.country || c.req.header('cf-ipcountry') || '';
    const day = new Date().toISOString().slice(0, 10);
    const visitor = await visitorHash(`${ip}|${ua}|${day}|${cfg.jwtSecret}`);
    const { device, browser } = parseUserAgent(ua);

    await db.recordPageView({
      path,
      referrerHost: safeHost(body.referrer),
      country,
      device,
      browser,
      visitor,
    });
    return c.body(null, 204);
  });

  /* ---------------- auth ---------------- */

  app.get('/api/auth/google/config', (c) => c.json({
    enabled: Boolean(cfg.googleClientId),
    clientId: cfg.googleClientId || null,
  }));

  app.post('/api/auth/google', async (c) => {
    if (!cfg.googleClientId) {
      return c.json({ message: 'Google sign-in is not configured for this deployment.' }, 503);
    }

    const body = await readJson(c);
    if (!body) return c.json({ message: 'Invalid request body.' }, 400);

    const profile = await verifyGoogleIdToken(body.credential, cfg.googleClientId);
    if (!profile || !validEmail(profile.email)) {
      return c.json({ message: 'Google sign-in could not be verified. Please try again.' }, 401);
    }

    let user = await db.findUserByEmail(profile.email);
    if (!user) {
      // The users table requires a password hash. Google accounts never use
      // this value, so store a hash of random, discarded data.
      const randomPassword = `${globalThis.crypto.randomUUID()}-${Date.now()}`;
      const { hash, salt } = await hashPassword(randomPassword);
      try {
        user = await db.createUser({
          email: profile.email,
          passwordHash: hash,
          passwordSalt: salt,
        });
      } catch {
        // Another request may have created the account in the meantime.
        user = await db.findUserByEmail(profile.email);
      }
    }

    if (!user) return c.json({ message: 'Could not create your account. Please try again.' }, 500);
    if (Number(user.disabled)) {
      return c.json({ message: 'This account is suspended. Contact the site owner.' }, 403);
    }

    const token = await signToken(user, authConfig);
    return c.json({ token, email: user.email, plan: user.plan, isAdmin: isAdminEmail(user.email) });
  });

  app.post('/api/auth/register', async (c) => {
    const body = await readJson(c);
    if (!body) return c.json({ message: 'Invalid request body.' }, 400);

    const email = normalizeEmail(body.email);
    const password = String(body.password || '');
    if (!validEmail(email)) return c.json({ message: 'Enter a valid email address.' }, 400);
    if (password.length < 6) return c.json({ message: 'Password must be at least 6 characters.' }, 400);
    if (await db.findUserByEmail(email)) {
      return c.json({ message: 'An account with this email already exists.' }, 400);
    }

    const { hash, salt } = await hashPassword(password);
    const user = await db.createUser({ email, passwordHash: hash, passwordSalt: salt });
    const token = await signToken(user, authConfig);
    return c.json({ token, email: user.email, plan: user.plan, isAdmin: isAdminEmail(user.email) });
  });

  app.post('/api/auth/login', async (c) => {
    const body = await readJson(c);
    if (!body) return c.json({ message: 'Invalid request body.' }, 400);

    const email = normalizeEmail(body.email);
    const password = String(body.password || '');
    const user = await db.findUserByEmail(email);
    if (!user || !(await verifyPassword(password, user.password_salt, user.password_hash))) {
      return c.json({ message: 'Invalid email or password.' }, 401);
    }
    if (Number(user.disabled)) {
      return c.json({ message: 'This account is suspended. Contact the site owner.' }, 403);
    }
    const token = await signToken(user, authConfig);
    return c.json({ token, email: user.email, plan: user.plan, isAdmin: isAdminEmail(user.email) });
  });

  app.get('/api/auth/me', requireUser, async (c) => {
    const claims = c.get('user');
    const user = await db.findUserById(claims.sub);
    if (!user) return c.json({ message: 'Please sign in again.' }, 401);
    if (Number(user.disabled)) {
      return c.json({ message: 'This account is suspended. Contact the site owner.' }, 403);
    }
    return c.json({
      email: user.email,
      plan: user.plan,
      createdAt: user.created_at,
      isAdmin: isAdminEmail(user.email),
    });
  });

  /* ---------------- admin (allowlist only) ---------------- */

  app.get('/api/admin/overview', requireUser, requireAdmin, async (c) => {
    const data = await db.adminOverview();
    return c.json({
      ...data,
      system: {
        database: db.driver,
        storage: storage?.driver || 'unknown',
        retentionHours: cfg.retentionHours,
        analyticsRetentionDays: cfg.analyticsRetentionDays,
        googleSignIn: Boolean(cfg.googleClientId),
        adminCount: adminEmails.size,
        freeMaxFiles: cfg.freeMaxFiles,
        freeMaxBytes: cfg.freeMaxBytes,
        proMaxFiles: cfg.proMaxFiles,
        proMaxBytes: cfg.proMaxBytes,
      },
      generatedAt: new Date().toISOString(),
    });
  });

  app.get('/api/admin/analytics', requireUser, requireAdmin, async (c) => {
    const days = Number(c.req.query('days') || 30);
    return c.json(await db.adminAnalytics(days));
  });

  app.get('/api/admin/users', requireUser, requireAdmin, async (c) => {
    const search = c.req.query('search') || '';
    const limit = Number(c.req.query('limit') || 100);
    return c.json(await db.adminListUsers(search, limit));
  });

  app.patch('/api/admin/users/:id', requireUser, requireAdmin, async (c) => {
    const claims = c.get('user');
    const id = Number(c.req.param('id'));
    const user = await db.findUserById(id);
    if (!user) return c.json({ message: 'User not found.' }, 404);

    const body = await readJson(c);
    if (!body) return c.json({ message: 'Invalid request body.' }, 400);

    const isSelf = normalizeEmail(user.email) === normalizeEmail(claims.email);
    const changes = {};

    if (body.plan !== undefined) {
      const plan = String(body.plan);
      if (!['Free', 'Pro'].includes(plan)) {
        return c.json({ message: 'Plan must be Free or Pro.' }, 400);
      }
      changes.plan = plan;
    }
    if (body.disabled !== undefined) {
      const disabled = Boolean(body.disabled);
      if (isSelf && disabled) {
        return c.json({ message: 'You cannot suspend your own admin account.' }, 400);
      }
      changes.disabled = disabled;
    }
    if (!Object.keys(changes).length) {
      return c.json({ message: 'No supported changes were provided.' }, 400);
    }

    if (changes.plan) await db.adminSetUserPlan(id, changes.plan);
    if (changes.disabled !== undefined) await db.adminSetUserDisabled(id, changes.disabled);

    await db.recordAdminAudit({
      adminEmail: claims.email,
      action: 'user.update',
      target: user.email,
      detail: JSON.stringify(changes),
    });
    return c.json({ ok: true });
  });

  app.delete('/api/admin/users/:id', requireUser, requireAdmin, async (c) => {
    const claims = c.get('user');
    const id = Number(c.req.param('id'));
    const user = await db.findUserById(id);
    if (!user) return c.json({ message: 'User not found.' }, 404);
    if (isAdminEmail(user.email)) {
      return c.json({ message: 'Admin accounts cannot be deleted from the console.' }, 400);
    }

    const refs = await db.adminUserStorageRefs(id);
    for (const row of refs) {
      for (const ref of [row.original_file, row.corrected_file, row.report_file]) {
        if (ref) await storage.delete(ref);
      }
    }
    await db.adminDeleteUser(id);
    await db.recordAdminAudit({
      adminEmail: claims.email,
      action: 'user.delete',
      target: user.email,
    });
    return c.json({ ok: true });
  });

  app.get('/api/admin/jobs', requireUser, requireAdmin, async (c) => {
    const status = c.req.query('status') || '';
    const limit = Number(c.req.query('limit') || 100);
    return c.json(await db.adminListJobs(status, limit));
  });

  app.post('/api/admin/jobs/:id/retry', requireUser, requireAdmin, async (c) => {
    const claims = c.get('user');
    const id = Number(c.req.param('id'));
    const job = await db.getJobById(id);
    if (!job) return c.json({ message: 'Job not found.' }, 404);

    const refs = await db.adminJobStorageRefs(id);
    for (const row of refs) {
      for (const ref of [row.corrected_file, row.report_file]) {
        if (ref) await storage.delete(ref);
      }
    }

    await db.adminResetJob(id);
    schedule(runJob(id, { db, storage }).catch(async (err) => {
      console.error(`Admin retry for job ${id} failed:`, err);
      try {
        await db.saveJobStatus(id, 'Failed', new Date().toISOString(), err?.message || String(err));
      } catch { /* ignore */ }
    }));
    await db.recordAdminAudit({
      adminEmail: claims.email,
      action: 'job.retry',
      target: `#${id}`,
      detail: job.platform,
    });
    return c.json({ ok: true, status: 'Queued' }, 202);
  });

  app.delete('/api/admin/jobs/:id', requireUser, requireAdmin, async (c) => {
    const claims = c.get('user');
    const id = Number(c.req.param('id'));
    const job = await db.getJobById(id);
    if (!job) return c.json({ message: 'Job not found.' }, 404);

    const refs = await db.adminJobStorageRefs(id);
    for (const row of refs) {
      for (const ref of [row.original_file, row.corrected_file, row.report_file]) {
        if (ref) await storage.delete(ref);
      }
    }
    await db.adminDeleteJob(id);
    await db.recordAdminAudit({
      adminEmail: claims.email,
      action: 'job.delete',
      target: `#${id}`,
      detail: job.platform,
    });
    return c.json({ ok: true });
  });

  app.post('/api/admin/cleanup', requireUser, requireAdmin, async (c) => {
    const claims = c.get('user');
    const removed = await runCleanup({
      db,
      storage,
      retentionHours: cfg.retentionHours,
      analyticsRetentionDays: cfg.analyticsRetentionDays,
    });
    await db.recordAdminAudit({
      adminEmail: claims.email,
      action: 'storage.cleanup',
      detail: `files=${removed}`,
    });
    return c.json({ ok: true, files: removed });
  });

  app.get('/api/admin/settings', requireUser, requireAdmin, async (c) => {
    return c.json(settingsView(await db.adminGetSettings()));
  });

  app.put('/api/admin/settings', requireUser, requireAdmin, async (c) => {
    const claims = c.get('user');
    const body = await readJson(c);
    if (!body) return c.json({ message: 'Invalid request body.' }, 400);

    const patch = {};
    for (const key of Object.keys(SETTING_DEFAULTS)) {
      if (body[key] === undefined) continue;
      if (key === 'announcement_enabled' || key === 'maintenance_enabled') {
        patch[key] = body[key] ? '1' : '0';
      } else if (key === 'announcement_tone') {
        patch[key] = ['info', 'warning', 'success'].includes(body[key]) ? body[key] : 'info';
      } else {
        patch[key] = String(body[key]).slice(0, 280);
      }
    }
    if (!Object.keys(patch).length) {
      return c.json({ message: 'No site settings were provided.' }, 400);
    }

    await db.adminSaveSettings(patch);
    await db.recordAdminAudit({
      adminEmail: claims.email,
      action: 'settings.update',
      detail: Object.keys(patch).join(', '),
    });
    return c.json(settingsView(await db.adminGetSettings()));
  });

  app.get('/api/admin/audit', requireUser, requireAdmin, async (c) => {
    return c.json(await db.adminAudit(Number(c.req.query('limit') || 50)));
  });

  /* ---------------- tools ---------------- */

  app.get('/api/tools/profiles', (c) => {
    const out = {};
    for (const [key, value] of Object.entries(profiles)) {
      out[key] = { label: value.label, required: value.required };
    }
    return c.json(out);
  });

  app.get('/api/tools/templates', (c) => c.json(templates));

  app.post('/api/tools/validate', async (c) => {
    const body = await readJson(c);
    if (!body || typeof body.text !== 'string' || !body.text.trim()) {
      return c.json({ message: 'No file content was provided.' }, 400);
    }
    if (byteLength(body.text) > cfg.anonTextLimit) {
      return c.json({
        message: 'This file is too large for the free online validator. Create a job in the dashboard for larger files.',
      }, 413);
    }
    if (looksBinary(body.text)) {
      return c.json({
        message: 'This file looks like a binary file, not CSV or TSV text. Export it as CSV or TSV first.',
      }, 415);
    }
    const parsed = table(body.text);
    if (!parsed.headers.length) return c.json({ message: 'No header row was found in this file.' }, 400);
    const result = analyze(parsed, body.platform || 'generic');
    trackTool({
      tool: 'validate',
      platform: body.platform || 'generic',
      rows: result.rows,
      errors: result.errors,
      warnings: result.warnings,
    });
    return c.json(result);
  });

  app.post('/api/tools/map', async (c) => {
    const body = await readJson(c);
    if (!body || typeof body.text !== 'string' || !body.text.trim()) {
      return c.json({ message: 'No file content was provided.' }, 400);
    }
    if (byteLength(body.text) > cfg.anonTextLimit) {
      return c.json({ message: 'This file is too large for the online mapper. Create a job in the dashboard for larger files.' }, 413);
    }
    if (looksBinary(body.text)) {
      return c.json({ message: 'This file looks like a binary file, not CSV or TSV text. Export it as CSV or TSV first.' }, 415);
    }
    const templateKey = templates[body.template] ? body.template : 'generic';
    const parsed = table(body.text);
    const mapping = body.mapping && typeof body.mapping === 'object'
      ? body.mapping
      : suggestMapping(parsed.headers, templateKey);
    const mapped = applyMapping(parsed.headers, parsed.rows, templateKey, mapping);
    trackTool({ tool: 'map', platform: templateKey, rows: mapped.rows.length });
    return c.json({
      sourceHeaders: parsed.headers,
      targets: templates[templateKey],
      mapping,
      headers: mapped.headers,
      rows: mapped.rows.slice(0, 50),
      total: mapped.rows.length,
      csv: mapped.rows.length || mapped.headers.length
        ? stringifyCsv(mapped.headers, mapped.rows)
        : '',
    });
  });

  app.post('/api/tools/types', async (c) => {
    const body = await readJson(c);
    if (!body || typeof body.text !== 'string' || !body.text.trim()) {
      return c.json({ message: 'No file content was provided.' }, 400);
    }
    if (byteLength(body.text) > cfg.anonTextLimit) {
      return c.json({ message: 'This file is too large for the online type checker. Create a job in the dashboard for larger files.' }, 413);
    }
    if (looksBinary(body.text)) {
      return c.json({ message: 'This file looks like a binary file, not CSV or TSV text. Export it as CSV or TSV first.' }, 415);
    }
    const parsed = table(body.text);
    const columns = profileTypes(parsed);
    const fixed = fixTypes(parsed);
    trackTool({ tool: 'types', rows: fixed.rows.length });
    return c.json({ columns, csv: stringifyCsv(fixed.headers, fixed.rows, fixed.delimiter) });
  });

  app.post('/api/tools/encoding', async (c) => {
    const body = await readJson(c);
    if (!body || typeof body.text !== 'string') {
      return c.json({ message: 'No text was provided.' }, 400);
    }
    if (byteLength(body.text) > cfg.anonTextLimit) {
      return c.json({ message: 'This text is too large for online repair. Create a job in the dashboard for larger files.' }, 413);
    }
    if (looksBinary(body.text)) {
      return c.json({ message: 'This file looks like a binary file, not CSV or TSV text. Export it as CSV or TSV first.' }, 415);
    }
    const text = repairEncoding(body.text, {
      fixMojibake: body.fixMojibake !== false,
      removeBom: body.removeBom !== false,
      trimCells: body.trimCells !== false,
      normalizeLines: body.normalizeLines !== false,
      removeEmptyRows: body.removeEmptyRows !== false,
    });
    trackTool({ tool: 'encoding' });
    return c.json({ text });
  });

  /* ---------------- jobs ---------------- */

  app.use('/api/jobs', bodyLimit({
    maxSize: requestLimit,
    onError: (c) => c.json({ message: 'Upload is too large for this server.' }, 413),
  }));

  app.post('/api/jobs', requireUser, requireActive, async (c) => {
    const claims = c.get('user');
    const body = await c.req.parseBody({ all: true });

    const raw = body.files;
    let files = raw == null ? [] : Array.isArray(raw) ? raw : [raw];
    files = files.filter((f) => f && typeof f === 'object' && typeof f.arrayBuffer === 'function' && f.size > 0);

    if (!files.length) return c.json({ message: 'Select at least one CSV file.' }, 400);

    const isPro = String(claims.plan || 'Free').toLowerCase() === 'pro';
    const maxFiles = isPro ? cfg.proMaxFiles : cfg.freeMaxFiles;
    const maxBytes = isPro ? cfg.proMaxBytes : cfg.freeMaxBytes;

    if (files.length > maxFiles) {
      return c.json({ message: `Your plan allows up to ${maxFiles} files per job.` }, 400);
    }
    const totalBytes = files.reduce((sum, f) => sum + f.size, 0);
    if (totalBytes > maxBytes) {
      return c.json({ message: `Your plan allows up to ${Math.round(maxBytes / 1_000_000)} MB per job.` }, 400);
    }

    const platform = Array.isArray(body.platform) ? body.platform[0] : (body.platform || 'generic');
    const job = await db.createJob(claims.sub, platform);

    for (const file of files) {
      const fileId = await db.addJobFile(job.id, file.name || 'upload.csv');
      const bytes = new Uint8Array(await file.arrayBuffer());
      const ref = await storage.put(`${job.id}/${fileId}.csv`, bytes, 'text/csv');
      await db.setOriginalRef(fileId, ref);
    }

    schedule(runJob(job.id, { db, storage }).catch(async (err) => {
      console.error(`Job ${job.id} failed unexpectedly:`, err);
      try {
        await db.saveJobStatus(job.id, 'Failed', new Date().toISOString(), err?.message || String(err));
      } catch {
        /* ignore */
      }
    }));
    schedule(runCleanup({ db, storage, retentionHours: cfg.retentionHours }).catch(() => {}));

    return c.json({ id: job.id, status: 'Queued', files: files.length }, 202);
  });

  app.get('/api/jobs', requireUser, requireActive, async (c) => {
    const claims = c.get('user');
    return c.json(await db.listJobs(claims.sub));
  });

  app.get('/api/jobs/:id', requireUser, requireActive, async (c) => {
    const claims = c.get('user');
    const job = await db.getJobForUser(c.req.param('id'), claims.sub);
    return job ? c.json(job) : c.json({ message: 'Job not found.' }, 404);
  });

  app.get('/api/jobs/:id/download/:fileId', requireUser, requireActive, async (c) => {
    const claims = c.get('user');
    const jobId = Number(c.req.param('id'));
    const fileId = Number(c.req.param('fileId'));
    const file = await db.getFileForUser(jobId, fileId, claims.sub);
    if (!file) return c.json({ message: 'File not found.' }, 404);

    const kind = (c.req.query('kind') || 'corrected').toLowerCase();
    const ref = kind === 'report' ? file.report_file : file.corrected_file;
    if (!ref) {
      return c.json({ message: 'This temporary file has expired. Run the job again to regenerate it.' }, 410);
    }

    const bytes = await storage.get(ref);
    if (!bytes) {
      return c.json({ message: 'This temporary file has expired. Run the job again to regenerate it.' }, 410);
    }

    const suffix = kind === 'report' ? '_report' : '_corrected';
    const downloadName = `${baseName(file.original_name)}${suffix}.csv`;

    return c.body(bytes, 200, {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${downloadName.replace(/["\\]/g, '_')}"`,
    });
  });

/* ---------------- errors ---------------- */

app.notFound((c) => c.json({ message: 'Not found.' }, 404));
app.onError((err, c) => {
  const message = err?.message || String(err);
  if (/database is not configured|D1 binding/i.test(message)) {
    console.error('Database is not configured:', message);
    return c.json({ message: 'The database is not configured for this deployment.' }, 503);
  }
  console.error('Unhandled API error:', err);
  return c.json({ message: 'Unexpected server error.' }, 500);
});

return app;
}

import { serve } from '@hono/node-server';
import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { bodyLimit } from 'hono/body-limit';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';

import {
  createJob,
  addJobFile,
  createUser,
  findUserByEmail,
  findUserById,
  getFileForUser,
  getJobForUser,
  listJobs,
} from './db.js';
import {
  hashPassword,
  normalizeEmail,
  requireAuth,
  signToken,
  validEmail,
  verifyPassword,
} from './auth.js';
import {
  analyze,
  applyMapping,
  fixTypes,
  profileTypes,
  profiles,
  repairEncoding,
  suggestMapping,
  table,
  templates,
} from './engine.js';
import { enqueue, startCleanup } from './jobs.js';
import { correctedPath, reportPath, saveOriginal } from './storage.js';

const PORT = Number(process.env.PORT || 5080);
const ANON_TEXT_LIMIT = Number(process.env.ANON_TEXT_LIMIT || 1_000_000);
const FREE_MAX_FILES = Number(process.env.FREE_MAX_FILES || 5);
const FREE_MAX_BYTES = Number(process.env.FREE_MAX_BYTES || 5_000_000);
const PRO_MAX_FILES = Number(process.env.PRO_MAX_FILES || 50);
const PRO_MAX_BYTES = Number(process.env.PRO_MAX_BYTES || 50_000_000);
const RETENTION_HOURS = Number(process.env.RETENTION_HOURS || 24);
const REQUEST_LIMIT = Math.max(PRO_MAX_BYTES, 60_000_000);

const allowedOrigins = new Set([
  'http://localhost:4200',
  'https://localhost:4200',
  'http://127.0.0.1:4200',
  'https://127.0.0.1:4200',
  'http://localhost:4000',
  'https://localhost:4000',
  'http://127.0.0.1:4000',
]);

const app = new Hono();

app.use('*', cors({
  origin: (origin) => (allowedOrigins.has(origin) ? origin : undefined),
  allowHeaders: ['Content-Type', 'Authorization'],
  allowMethods: ['GET', 'POST', 'OPTIONS'],
  maxAge: 86400,
}));

async function readJson(c) {
  try {
    return await c.req.json();
  } catch {
    return null;
  }
}

function byteLength(text) {
  return Buffer.byteLength(String(text ?? ''), 'utf8');
}

/* ---------------- health ---------------- */

app.get('/', (c) => c.json({
  service: 'ImportGuard API (Hono)',
  status: 'ok',
  endpoints: ['/api/auth', '/api/tools', '/api/jobs'],
}));

/* ---------------- auth ---------------- */

app.post('/api/auth/register', async (c) => {
  const body = await readJson(c);
  if (!body) return c.json({ message: 'Invalid request body.' }, 400);

  const email = normalizeEmail(body.email);
  const password = String(body.password || '');
  if (!validEmail(email)) return c.json({ message: 'Enter a valid email address.' }, 400);
  if (password.length < 6) return c.json({ message: 'Password must be at least 6 characters.' }, 400);
  if (findUserByEmail(email)) return c.json({ message: 'An account with this email already exists.' }, 400);

  const { hash, salt } = hashPassword(password);
  const user = createUser({ email, passwordHash: hash, passwordSalt: salt });
  return c.json({ token: signToken(user), email: user.email, plan: user.plan });
});

app.post('/api/auth/login', async (c) => {
  const body = await readJson(c);
  if (!body) return c.json({ message: 'Invalid request body.' }, 400);

  const email = normalizeEmail(body.email);
  const password = String(body.password || '');
  const user = findUserByEmail(email);
  if (!user || !verifyPassword(password, user.password_salt, user.password_hash)) {
    return c.json({ message: 'Invalid email or password.' }, 401);
  }
  return c.json({ token: signToken(user), email: user.email, plan: user.plan });
});

app.get('/api/auth/me', requireAuth, (c) => {
  const claims = c.get('user');
  const user = findUserById(claims.sub);
  if (!user) return c.json({ message: 'Please sign in again.' }, 401);
  return c.json({ email: user.email, plan: user.plan, createdAt: user.created_at });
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
  if (byteLength(body.text) > ANON_TEXT_LIMIT) {
    return c.json({
      message: 'This file is too large for the free online validator. Create a job in the dashboard for larger files.',
    }, 413);
  }
  const parsed = table(body.text);
  if (!parsed.headers.length) return c.json({ message: 'No header row was found in this file.' }, 400);
  return c.json(analyze(parsed, body.platform || 'generic'));
});

app.post('/api/tools/map', async (c) => {
  const body = await readJson(c);
  if (!body || typeof body.text !== 'string' || !body.text.trim()) {
    return c.json({ message: 'No file content was provided.' }, 400);
  }
  const templateKey = templates[body.template] ? body.template : 'generic';
  const parsed = table(body.text);
  const mapping = body.mapping && typeof body.mapping === 'object'
    ? body.mapping
    : suggestMapping(parsed.headers, templateKey);
  const mapped = applyMapping(parsed.headers, parsed.rows, templateKey, mapping);
  return c.json({
    sourceHeaders: parsed.headers,
    targets: templates[templateKey],
    mapping,
    headers: mapped.headers,
    rows: mapped.rows.slice(0, 50),
    total: mapped.rows.length,
    csv: mapped.rows.length || mapped.headers.length ? stringifyCsv(mapped.headers, mapped.rows) : '',
  });
});

app.post('/api/tools/types', async (c) => {
  const body = await readJson(c);
  if (!body || typeof body.text !== 'string' || !body.text.trim()) {
    return c.json({ message: 'No file content was provided.' }, 400);
  }
  const parsed = table(body.text);
  const columns = profileTypes(parsed);
  const fixed = fixTypes(parsed);
  return c.json({ columns, csv: stringifyCsv(fixed.headers, fixed.rows, fixed.delimiter) });
});

app.post('/api/tools/encoding', async (c) => {
  const body = await readJson(c);
  if (!body || typeof body.text !== 'string') {
    return c.json({ message: 'No text was provided.' }, 400);
  }
  const text = repairEncoding(body.text, {
    fixMojibake: body.fixMojibake !== false,
    removeBom: body.removeBom !== false,
    trimCells: body.trimCells !== false,
    normalizeLines: body.normalizeLines !== false,
    removeEmptyRows: body.removeEmptyRows !== false,
  });
  return c.json({ text });
});

/* ---------------- jobs ---------------- */

app.use('/api/jobs', bodyLimit({
  maxSize: REQUEST_LIMIT,
  onError: (c) => c.json({ message: 'Upload is too large for this server.' }, 413),
}));

app.post('/api/jobs', requireAuth, async (c) => {
  const claims = c.get('user');
  const body = await c.req.parseBody({ all: true });

  const raw = body.files;
  let files = raw == null ? [] : Array.isArray(raw) ? raw : [raw];
  files = files.filter((f) => f && typeof f === 'object' && typeof f.arrayBuffer === 'function' && f.size > 0);

  if (!files.length) return c.json({ message: 'Select at least one CSV file.' }, 400);

  const plan = String(claims.plan || 'Free');
  const isPro = plan.toLowerCase() === 'pro';
  const maxFiles = isPro ? PRO_MAX_FILES : FREE_MAX_FILES;
  const maxBytes = isPro ? PRO_MAX_BYTES : FREE_MAX_BYTES;

  if (files.length > maxFiles) {
    return c.json({ message: `Your plan allows up to ${maxFiles} files per job.` }, 400);
  }
  const totalBytes = files.reduce((sum, f) => sum + f.size, 0);
  if (totalBytes > maxBytes) {
    return c.json({ message: `Your plan allows up to ${Math.round(maxBytes / 1_000_000)} MB per job.` }, 400);
  }

  const platform = Array.isArray(body.platform) ? body.platform[0] : (body.platform || 'generic');
  const job = createJob(claims.sub, platform);
  let saved = 0;

  for (const file of files) {
    const fileId = addJobFile(job.id, file.name || 'upload.csv');
    const buffer = Buffer.from(await file.arrayBuffer());
    await saveOriginal(job.id, fileId, buffer);
    saved++;
  }

  enqueue(job.id);
  return c.json({ id: job.id, status: 'Queued', files: saved }, 202);
});

app.get('/api/jobs', requireAuth, (c) => {
  const claims = c.get('user');
  return c.json(listJobs(claims.sub));
});

app.get('/api/jobs/:id', requireAuth, (c) => {
  const claims = c.get('user');
  const job = getJobForUser(c.req.param('id'), claims.sub);
  return job ? c.json(job) : c.json({ message: 'Job not found.' }, 404);
});

app.get('/api/jobs/:id/download/:fileId', requireAuth, async (c) => {
  const claims = c.get('user');
  const jobId = Number(c.req.param('id'));
  const fileId = Number(c.req.param('fileId'));
  const file = getFileForUser(jobId, fileId, claims.sub);
  if (!file) return c.json({ message: 'File not found.' }, 404);

  const kind = (c.req.query('kind') || 'corrected').toLowerCase();
  const filePath = kind === 'report'
    ? reportPath(jobId, fileId)
    : correctedPath(jobId, fileId);

  try {
    await stat(filePath);
  } catch {
    return c.json({ message: 'This temporary file has expired. Run the job again to regenerate it.' }, 410);
  }

  const buffer = await readFile(filePath);
  const suffix = kind === 'report' ? '_report' : '_corrected';
  const base = path.basename(file.original_name, path.extname(file.original_name));
  const downloadName = `${base}${suffix}.csv`;

  return c.body(buffer, 200, {
    'Content-Type': 'text/csv; charset=utf-8',
    'Content-Disposition': `attachment; filename="${downloadName.replace(/["\\]/g, '_')}"`,
    'Content-Length': String(buffer.length),
  });
});

/* ---------------- helpers ---------------- */

function stringifyCsv(headers, rows, delimiter = ',') {
  const escape = (v) => {
    const s = v == null ? '' : String(v);
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [headers, ...rows].map((r) => r.map(escape).join(delimiter)).join('\r\n');
}

app.notFound((c) => c.json({ message: 'Not found.' }, 404));
app.onError((err, c) => {
  console.error('Unhandled API error:', err);
  return c.json({ message: 'Unexpected server error.' }, 500);
});

startCleanup(RETENTION_HOURS);

serve({ fetch: app.fetch, port: PORT }, (info) => {
  console.log(`ImportGuard API (Hono) listening on http://localhost:${info.port}`);
});

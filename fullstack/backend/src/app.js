/* ImportGuard API routes.
 *
 * `createApp` receives the platform-specific database and storage adapters so
 * the exact same routes, validation engine and auth run on local Node, Vercel
 * Functions and Cloudflare Workers.
 */
import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { bodyLimit } from 'hono/body-limit';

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
import {
  hashPassword,
  normalizeEmail,
  requireAuth,
  signToken,
  validEmail,
  verifyPassword,
} from './auth.js';
import { runCleanup, runJob } from './process.js';

const encoder = new TextEncoder();

const DEFAULTS = {
  jwtSecret: 'importguard-dev-secret-change-me',
  jwtExpiryDays: 7,
  anonTextLimit: 1_000_000,
  freeMaxFiles: 5,
  freeMaxBytes: 5_000_000,
  proMaxFiles: 50,
  proMaxBytes: 50_000_000,
  retentionHours: 24,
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

  const schedule = typeof background === 'function'
    ? background
    : (promise) => { promise.catch((err) => console.error('Background task failed:', err)); };

  const app = new Hono();

  app.use('*', cors({
    // Bearer-token auth (no cookies), so reflecting the caller origin keeps
    // local, Vercel and Pages deployments working without a fixed allowlist.
    origin: (origin) => origin || '*',
    allowHeaders: ['Content-Type', 'Authorization'],
    allowMethods: ['GET', 'POST', 'OPTIONS'],
    maxAge: 86400,
  }));

  /* ---------------- web interface ---------------- */
  // Serve the main HTML interface page
  app.get('/', (c) => {
    // Return the index.html content - in production this would be read from disk
    // For now, show the API info with instructions
    return c.html(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>ImportGuard — Web Interface</title>
  <style>
    body { font-family: system-ui, sans-serif; max-width: 800px; margin: 2rem; padding: 1rem; }
    .api-info { background: #f0f2f5; padding: 1rem; border-radius: 8px; margin: 1rem 0; }
    .endpoint { word-break: break-all; }
  </style>
</head>
<body>
  <h1>ImportGuard</h1>
  <div class="api-info">
    <strong>API is running.</strong><br>
    The full web interface is not deployed yet.<br>
    <a href="/api">API Documentation</a>
  </div>
  <h2>API Endpoints</h2>
  <pre class="endpoint">${JSON.stringify({
    service: 'ImportGuard API (Hono)',
    status: 'ok',
    endpoints: ['/api/auth', '/api/tools', '/api/jobs'],
    web: 'Deploy Angular frontend to see web interface'
  }, null, 2)}</pre>
</body>
</html>`);
  });

  // Serve static tool HTML pages
  app.get('/validator.html', (c) => {
    return c.html(validateHtml());
  });

  app.get('/tools.html', (c) => {
    return c.html(toolsHtml());
  });

  app.get('/guides.html', (c) => {
    return c.html(guidesHtml());
  });

  app.get('/pricing.html', (c) => {
    return c.html(pricingHtml());
  });

  app.get('/about.html', (c) => {
    return c.html(aboutHtml());
  });

  /* ---------------- health ---------------- */

  app.get('/api', (c) => c.json({
    service: 'ImportGuard API (Hono)',
    status: 'ok',
    storage: storage?.driver || 'unknown',
    database: db?.driver || 'unknown',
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
    if (await db.findUserByEmail(email)) {
      return c.json({ message: 'An account with this email already exists.' }, 400);
    }

    const { hash, salt } = await hashPassword(password);
    const user = await db.createUser({ email, passwordHash: hash, passwordSalt: salt });
    const token = await signToken(user, authConfig);
    return c.json({ token, email: user.email, plan: user.plan });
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
    const token = await signToken(user, authConfig);
    return c.json({ token, email: user.email, plan: user.plan });
  });

  app.get('/api/auth/me', requireUser, async (c) => {
    const claims = c.get('user');
    const user = await db.findUserById(claims.sub);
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
    if (byteLength(body.text) > cfg.anonTextLimit) {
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
    maxSize: requestLimit,
    onError: (c) => c.json({ message: 'Upload is too large for this server.' }, 413),
  }));

  app.post('/api/jobs', requireUser, async (c) => {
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

  app.get('/api/jobs', requireUser, async (c) => {
    const claims = c.get('user');
    return c.json(await db.listJobs(claims.sub));
  });

  app.get('/api/jobs/:id', requireUser, async (c) => {
    const claims = c.get('user');
    const job = await db.getJobForUser(c.req.param('id'), claims.sub);
    return job ? c.json(job) : c.json({ message: 'Job not found.' }, 404);
  });

  app.get('/api/jobs/:id/download/:fileId', requireUser, async (c) => {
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

/* ---------------- static HTML content ---------------- */

function validateHtml() {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>Universal CSV Import Validator — ImportGuard</title>
  <meta name="description" content="Validate, diagnose and repair CSV and Excel files before importing into Shopify, WooCommerce, HubSpot, Salesforce or Magento">
  <link rel="stylesheet" href="/css/style.css">
</head>
<body data-active="Home">
  <div id="site-header"></div>
  <main>
    <section class="container hero">
      <div>
        <div class="eyebrow">◈ Data import intelligence · Free online tools</div>
        <h1>Stop import errors<br><span class="gradient">before they happen.</span></h1>
        <p class="lead">Upload a spreadsheet, choose where it is going, and get a clear diagnosis — missing fields, bad prices, duplicate SKUs, mixed dates — plus a corrected file you can actually import.</p>
        <div class="hero-actions">
          <a class="btn primary" href="/">Home</a>
          <a class="btn" href="/tools">Explore all tools</a>
        </div>
        <div class="trust">
          <span><b>✓</b> No sign-up required</span>
          <span><b>✓</b> Files stay in your browser</span>
          <span><b>✓</b> Corrected file + full report</span>
        </div>
      </div>
      <div class="hero-visual" aria-label="Example import readiness report">
        <div class="rp-head"><strong>Import readiness report</strong><span>products_export.csv</span></div>
        <div class="rp-stats">
          <div class="rp-stat bad"><b>18,420</b><span>Need correction</span></div>
          <div class="rp-stat good"><b>1,280</b><span>Valid rows</span></div>
          <div class="rp-stat err"><b>300</b><span>Errors</span></div>
        </div>
        <div class="rp-row"><span>Missing product title</span><div class="bar"><i style="width:78%"></i><b>320</b></div></div>
        <div class="rp-row"><span>Invalid price</span><div class="bar"><i style="width:51%"></i><b>210</b></div></div>
        <div class="rp-row"><span>Duplicate SKU</span><div class="bar"><i style="width:44%"></i><b>180</b></div></div>
        <div class="rp-row"><span>Invalid image URL</span><div class="bar"><i style="width:66%"></i><b>270</b></div></div>
        <div class="rp-row"><span>Missing variant data</span><div class="bar"><i style="width:72%"></i><b>300</b></div></div>
        <div class="rp-foot"><span>● Diagnostics complete</span><span>Download corrected file ↓</span></div>
      </div>
    </section>

    <section class="section">
      <div class="container">
        <div class="section-head">
          <div><div class="eyebrow">The problem</div><h2>"Why won't my file import?"</h2>
          <p>Most tools clean a CSV. ImportGuard answers the actual question: is this file ready for the system you are sending it to, and exactly what will break?</p></div>
        </div>
        <div class="grid four">
          <div class="card"><div class="ic">⌁</div><h3>Shopify rejects it</h3><p>Missing handle, invalid variant price or duplicate SKU — find the exact row before Shopify does.</p></div>
          <div class="card"><div class="ic">▦</div><h3>Dates changed</h3><p>Five different date formats in one column? We detect and normalize them to ISO.</p></div>
          <div class="card"><div class="ic">⧉</div><h3>Duplicate customers</h3><p>Catch exact duplicates across emails, IDs and SKUs inside a single file.</p></div>
          <div class="card"><div class="ic">⇄</div><h3>CRM says no</h3><p>Required fields, emails and phone formats validated against HubSpot or Salesforce rules.</p></div>
        </div>
      </div>
    </section>

    <section class="section" id="flagship">
      <div class="container">
        <div class="section-head">
          <div><div class="eyebrow">Flagship tools</div><h2>Five tools. One clear workflow.</h2>
          <p>Start with a diagnosis, map the columns, fix the types and repair the encoding. Every tool gives you a downloadable result.</p></div>
          <a class="btn sm" href="/tools">View all tools →</a>
        </div>
        <div class="grid">
          <a class="card feature" href="/validator.html" style="position:relative"><div class="ic">✚</div><h3>Universal CSV Import Validator</h3>
            <p>Detect columns, validate required fields, prices, emails, URLs, duplicates and types for any destination.</p>
            <div class="meta"><span class="tag">Most used</span><span>CSV · XLSX</span></div></a>
          <a class="card" href="shopify-csv-validator.html"><div class="ic">◈</div><h3>Shopify Product CSV Validator</h3>
            <p>Shopify-specific required fields, variants, SKUs, prices and image URLs — checked in one pass.</p>
            <div class="meta"><span class="tag">Platform</span><span>Shopify</span></div></a>
          <a class="card" href="column-mapper.html"><div class="ic">⇄</div><h3>CSV Column Mapping Studio</h3>
            <p>Map old column names to a destination template automatically, preview the result and export.</p>
            <div class="meta"><span class="tag">Migration</span><span>5 templates</span></div></a>
          <a class="card" href="data-type-checker.html"><div class="ic">⌗</div><h3>Data Type Checker</h3>
            <p>Find mixed column types, numbers stored as text and inconsistent date formats — then auto-fix.</p>
            <div class="meta"><span class="tag">Repair</span><span>Column profiling</span></div></a>
          <a class="card" href="encoding-repair.html"><div class="ic">⌘</div><h3>Encoding & Formatting Repair</h3>
            <p>Repair mojibake, BOM marks, stray spaces and broken line endings with a live before/after preview.</p>
            <div class="meta"><span class="tag">Repair</span><span>UTF-8</span></div></a>
          <a class="card" href="guides.html"><div class="ic">◎</div><h3>Import Guides</h3>
            <p>Short, practical guides for the errors people search for most — with the fix attached.</p>
            <div class="meta"><span class="tag">Resources</span><span>SEO library</span></div></a>
        </div>
      </div>
    </section>

    <section class="section">
      <div class="container">
        <div class="section-head">
          <div><div class="eyebrow">How it works</div><h2>From broken file to clean import in four steps.</h2></div>
        </div>
        <div class="grid four">
          <div class="step"><div class="num">01 / UPLOAD</div><h3>Drop your file</h3><p>CSV, TSV or XLSX. Small and medium files are processed entirely in your browser.</p></div>
          <div class="step"><div class="num">02 / CHOOSE</div><h3>Pick the destination</h3><p>Shopify, WooCommerce, HubSpot, Salesforce, Magento or a generic import.</p></div>
          <div class="step"><div class="num">03 / DIAGNOSE</div><h3>Read the report</h3><p>Every issue with the row, column, severity and the value that caused it.</p></div>
          <div class="step"><div class="num">04 / FIX</div><h3>Download &amp; import</h3><p>Get a corrected CSV plus a full diagnostic report for your team.</p></div>
        </div>
      </div>
    </section>

    <section class="section">
      <div class="container cta-band">
        <div><div class="eyebrow">Try it now</div><h2>Your file is probably fine.<br>Let's prove it.</h2>
        <p>No account, no upload to a server, no credit card. The sample file shows the full report in seconds.</p></div>
        <div style="display:flex;gap:10px;flex-wrap:wrap"><a class="btn primary" href="/validator.html">Open the validator →</a><a class="btn" href="/tools.html">Browse tools</a></div>
      </div>
    </section>
  </main>

  <div id="site-footer"></div>
  <script src="js/csv-engine.js"></script>
  <script src="js/site.js"></script>
</body>
</html>`;
}

function toolsHtml() {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>Free Data Import Tools — ImportGuard</title>
  <meta name="description" content="Use the free single-file tools without an account">
  <link rel="stylesheet" href="/css/style.css">
</head>
<body data-active="Home">
  <div id="site-header"></div>
  <main>
    <section class="container page-hero">
      <div class="eyebrow">Tool directory</div>
      <h1>Every check between your file and a successful import.</h1>
      <p class="lead">Use the free single-file tools without an account. Sign in when you need bulk jobs, saved history and corrected downloads for many files at once.</p>
      <div class="hero-actions">
        <a class="btn primary" href="/validator.html">Start with the validator</a>
        <a class="btn" href="/pricing.html">Compare plans</a>
      </div>
    </section>

    <section class="section">
      <div class="container">
        <div class="section-head">
          <div><div class="eyebrow">Core tools</div><h2>Diagnose, map, repair.</h2></div>
        </div>
        <div class="grid">
          <a class="card feature" href="/validator.html">
            <div class="ic">⌘</div><h3>Universal CSV Import Validator</h3>
            <p>Full structural and type diagnosis for any CSV, with destination-specific rules for six platforms.</p>
            <div class="meta"><span class="tag">Live</span><span>Single file</span></div>
          </a>
          <a class="card" href="column-mapper.html">
            <div class="ic">⇄</div><h3>CSV Column Mapping Studio</h3>
            <p>Automatically suggest mappings from your source headers to a destination template, then export.</p>
            <div class="meta"><span class="tag">Live</span><span>6 templates</span></div>
          </a>
          <a class="card" href="data-type-checker.html">
            <div class="ic">▤</div><h3>Data Type Checker</h3>
            <p>Profile every column, find mixed types and inconsistent dates, and download a normalised copy.</p>
            <div class="meta"><span class="tag">Live</span><span>Column profiling</span></div>
          </a>
          <a class="card" href="encoding-repair.html">
            <div class="ic">≋</div><h3>Encoding &amp; Formatting Repair</h3>
            <p>Repair mojibake, BOM marks, stray whitespace and line endings with a live before/after view.</p>
            <div class="meta"><span class="tag">Live</span><span>UTF-8</span></div>
          </a>
        </div>
      </div>
    </section>

    <section class="section">
      <div class="container">
        <div class="section-head">
          <div><div class="eyebrow">Platform validators</div><h2>Rules from the destination system.</h2><p>Same engine, different required fields and validation rules.</p></div>
        </div>
        <div class="grid">
          @for (platform of platforms; track platform.key) {
            <a class="card" href="/${platform.key}-csv-validator">
              <div class="ic">{{ platform.icon }}</div><h3>{{ platform.name }}</h3>
              <p>{{ platform.blurb }}</p>
              <div class="meta"><span class="tag">{{ platform.tag }}</span><span>Validator</span></div>
            </a>
          }
        </div>
      </div>
    </section>

    <section class="section">
      <div class="container">
        <div class="section-head">
          <div><div class="eyebrow">Bulk workflow</div><h2>Many files, one queued job.</h2></div>
        </div>
        <div class="grid four">
          <div class="step"><div class="num">AUTH</div><h3>Create an account</h3><p>Email and password, JWT sessions, Free or Pro plan limits.</p></div>
          <div class="step"><div class="num">UPLOAD</div><h3>Queue a batch</h3><p>Select up to 5 files on Free, 50 on Pro, with per-plan size limits.</p></div>
          <div class="step"><div class="num">PROCESS</div><h3>Background worker</h3><p>A background worker validates each file and writes corrected CSV and report files.</p></div>
          <div class="step"><div class="num">DOWNLOAD</div><h3>Collect results</h3><p>Temporary files are cleaned automatically after the retention window.</p></div>
        </div>
        <div class="note">Bulk jobs require the ImportGuard API. Local development runs it at <code>http://localhost:5080</code>; deployed builds use the configured API URL.</div>
      </div>
    </section>
  </main>

  <div id="site-footer"></div>
  <script src="js/csv-engine.js"></script>
  <script src="js/site.js"></script>
</body>
</html>`;
}

function guidesHtml() {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>CSV Import Guides — ImportGuard</title>
  <meta name="description" content="Short, practical guides for the errors people search for most">
  <link rel="stylesheet" href="/css/style.css">
</head>
<body data-active="Home">
  <div id="site-header"></div>
  <main>
    <section class="container page-hero">
      <div class="eyebrow">Import guides</div>
      <h1>Short, practical guides for common import errors</h1>
      <p class="lead">Find the error you're seeing and get the fix attached.</p>
    </section>

    <section class="section">
      <div class="container">
        <div class="section-head">
          <div><div class="eyebrow">Common errors</div><h2>Most frequently searched issues</h2></div>
        </div>
        <div class="grid">
          <a class="card" href="#">
            <h3>Missing required fields</h3>
            <p>How to ensure all required columns are present before importing.</p>
          </a>
          <a class="card" href="#">
            <h3>Invalid email format</h3>
            <p>Detect and fix malformed email addresses in your CSV.</p>
          </a>
          <a class="card" href="#">
            <h3>Duplicate SKUs</h3>
            <p>Identify and resolve duplicate stock keeping units.</p>
          </a>
          <a class="card" href="#">
            <h3>Mixed date formats</h3>
            <p>Normalize inconsistent date formats to ISO standard.</p>
          </a>
        </div>
      </div>
    </section>

    <section class="section">
      <div class="container">
        <div class="section-head">
          <div><div class="eyebrow">Platform-specific guides</div></div>
        </div>
        <div class="grid">
          <a class="card" href="/shopify-csv-validator.html">Shopify import guide</a>
          <a class="card" href="/woocommerce-csv-validator.html">WooCommerce import guide</a>
          <a class="card" href="/hubspot-csv-validator.html">HubSpot import guide</a>
          <a class="card" href="/salesforce-csv-validator.html">Salesforce import guide</a>
          <a class="card" href="/magento-csv-validator.html">Magento import guide</a>
        </div>
      </div>
    </section>
  </main>

  <div id="site-footer"></div>
  <script src="js/csv-engine.js"></script>
  <script src="js/site.js"></script>
</body>
</html>`;
}

function pricingHtml() {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>Pricing — ImportGuard</title>
  <meta name="description" content="ImportGuard pricing plans">
  <link rel="stylesheet" href="/css/style.css">
</head>
<body data-active="Home">
  <div id="site-header"></div>
  <main>
    <section class="container page-hero">
      <div class="eyebrow">Pricing</div>
      <h1>Simple, transparent pricing for teams</h1>
    </section>

    <section class="section">
      <div class="container">
        <div class="section-head">
          <div><div class="eyebrow">Plan comparison</div></div>
        </div>
        <div class="grid">
          <div class="card pro">
            <div class="tag">Pro</div>
            <div class="price">$29/mo</div>
            <h3>Professional</h3>
            <ul>
              <li>Unlimited file validations</li>
              <li>Bulk import jobs</li>
              <li>Saved validation history</li>
              <li>Priority support</li>
            </ul>
          </div>
          <div class="card free">
            <div class="tag">Free</div>
            <div class="price">$0</div>
            <h3>Free</h3>
            <ul>
              <li>5 files per month</li>
              <li>Up to 5 MB per file</li>
              <li>Single-file validation</li>
              <li>Browser-based processing</li>
            </ul>
          </div>
        </div>
      </div>
    </section>
  </main>

  <div id="site-footer"></div>
  <script src="js/csv-engine.js"></script>
  <script src="js/site.js"></script>
</body>
</html>`;
}

function aboutHtml() {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>About — ImportGuard</title>
  <meta name="description" content="Learn about ImportGuard and our privacy philosophy">
  <link rel="stylesheet" href="/css/style.css">
</head>
<body data-active="Home">
  <div id="site-header"></div>
  <main>
    <section class="container page-hero">
      <div class="eyebrow">About</div>
      <h1>About ImportGuard</h1>
    </section>

    <section class="section">
      <div class="container">
        <div class="section-head">
          <div><div class="eyebrow">Our mission</div></div>
        </div>
        <div class="grid">
          <div class="card">
            <h3>Privacy first</h3>
            <p>All files are processed locally in your browser. Nothing is uploaded to our servers unless you create an account for bulk jobs.</p>
          </div>
          <div class="card">
            <h3>Built for developers</h3>
            <p>ImportGuard helps teams save time diagnosing and fixing CSV import errors before they reach production.</p>
          </div>
        </div>
      </div>
    </section>
  </main>

  <div id="site-footer"></div>
  <script src="js/csv-engine.js"></script>
  <script src="js/site.js"></script>
</body>
</html>`;
}

/* ---------------- errors ---------------- */

app.notFound((c) => c.json({ message: 'Not found.' }, 404));
app.onError((err, c) => {
  const message = err?.message || String(err);
  if (/No database configured|DATABASE_URL|POSTGRES_URL/i.test(message)) {
    console.error('Database is not configured:', message);
    return c.json({ message: 'The database is not configured for this deployment.' }, 503);
  }
  console.error('Unhandled API error:', err);
  return c.json({ message: 'Unexpected server error.' }, 500);
});

return app;
}

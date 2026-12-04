#!/usr/bin/env node
/* End-to-end smoke test for the ImportGuard Hono API.
 * Starts the API automatically when it is not already running.
 */
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const backendRoot = path.resolve(here, '..');
const base = (process.env.API_BASE || 'http://localhost:5080').replace(/\/$/, '');

let child = null;

function log(step) {
  console.log(`\n${step}`);
}

async function health() {
  try {
    const res = await fetch(`${base}/api`);
    if (!res.ok) return false;
    const body = await res.json();
    return body.status === 'ok';
  } catch {
    return false;
  }
}

async function waitForApi() {
  for (let i = 0; i < 60; i++) {
    if (await health()) return;
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`API did not become ready at ${base}`);
}

async function jsonRequest(pathname, options = {}) {
  const res = await fetch(`${base}${pathname}`, options);
  const text = await res.text();
  let body = null;
  try { body = text ? JSON.parse(text) : null; } catch { body = text; }
  return { res, body };
}

const csv = [
  'Title,Handle,Body HTML,Vendor,Product Category,Type,Tags,Published,Option1 Name,Option1 Value,Variant SKU,Variant Price,Variant Inventory Qty,Image Src',
  'Blue Widget,blue-widget,<p>Blue</p>,Acme,Home & Garden,Widgets,"blue, sale",TRUE,Color,Blue,SKU-001,19.99,12,https://example.com/blue.jpg',
  ',red-widget,<p>Red</p>,Acme,Home & Garden,Widgets,red,TRUE,Color,Red,SKU-001,$24.50,five,example.com/red.jpg',
  'Green Widget,green-widget,,Acme,Home & Garden,,green,FALSE,Size,M,SKU-003,0,,https://example.com/green.jpg',
].join('\n');

try {
  if (!(await health())) {
    console.log(`Starting API at ${base} ...`);
    child = spawn(process.execPath, ['src/index.js'], {
      cwd: backendRoot,
      env: { ...process.env, PORT: new URL(base).port || '5080' },
      stdio: 'ignore',
    });
    await waitForApi();
  } else {
    console.log(`Using API already running at ${base}`);
  }

  const stamp = Date.now();
  const email = `smoke${stamp}@example.com`;
  const password = 'SmokeTest123!';

  log('[1/6] Register + login');
  const reg = await jsonRequest('/api/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  if (reg.res.status !== 200 || !reg.body?.token) {
    throw new Error(`Register failed (${reg.res.status}): ${JSON.stringify(reg.body)}`);
  }
  const token = reg.body.token;
  const authHeaders = { Authorization: `Bearer ${token}` };
  console.log(`  user: ${reg.body.email} / plan: ${reg.body.plan}`);

  const login = await jsonRequest('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  if (login.res.status !== 200 || !login.body?.token) {
    throw new Error(`Login failed (${login.res.status}): ${JSON.stringify(login.body)}`);
  }

  log('[2/6] Validate CSV');
  const validate = await jsonRequest('/api/tools/validate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text: csv, platform: 'shopify' }),
  });
  if (validate.res.status !== 200) throw new Error(`Validate failed: ${JSON.stringify(validate.body)}`);
  const a = validate.body;
  console.log(`  rows=${a.rows} errors=${a.errors} warnings=${a.warnings} readiness=${a.readiness}%`);
  const types = [...new Set(a.issues.map((i) => i.type))];
  console.log(`  checks: ${types.join(', ')}`);
  if (!types.includes('Duplicate identifier')) throw new Error('Expected duplicate SKU detection');
  if (!types.includes('Invalid URL')) throw new Error('Expected invalid image URL detection');
  if (typeof a.correctedCsv !== 'string' || !a.correctedCsv.includes('Title')) {
    throw new Error('Validate did not return a corrected CSV');
  }

  log('[3/6] Map columns');
  const mapped = await jsonRequest('/api/tools/map', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text: csv, template: 'shopify' }),
  });
  if (mapped.res.status !== 200) throw new Error(`Map failed: ${JSON.stringify(mapped.body)}`);
  console.log(`  targets=${mapped.body.targets.length} previewRows=${mapped.body.rows.length}`);
  if (mapped.body.targets.length !== 14) throw new Error('Expected 14 Shopify targets');

  log('[4/6] Profile types');
  const typesRes = await jsonRequest('/api/tools/types', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text: csv }),
  });
  if (typesRes.res.status !== 200) throw new Error(`Types failed: ${JSON.stringify(typesRes.body)}`);
  console.log(`  columns=${typesRes.body.columns.length}`);
  if (typesRes.body.columns.length !== 14) throw new Error('Expected 14 profiled columns');

  log('[5/6] Repair encoding');
  const broken = 'product,name,note\nP1,CafÃ© Special,"  sweet  "';
  const fixed = await jsonRequest('/api/tools/encoding', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      text: broken, fixMojibake: true, removeBom: true, trimCells: true,
      normalizeLines: true, removeEmptyRows: true,
    }),
  });
  if (fixed.res.status !== 200) throw new Error(`Encoding failed: ${JSON.stringify(fixed.body)}`);
  if (!fixed.body.text.includes('Café')) throw new Error('Encoding repair did not fix mojibake');
  console.log(`  repaired: ${fixed.body.text.replace(/\r?\n/g, ' | ')}`);

  log('[6/6] Bulk job');
  const form = new FormData();
  form.append('platform', 'shopify');
  form.append('files', new Blob([csv], { type: 'text/csv' }), 'smoke-shopify.csv');
  const created = await jsonRequest('/api/jobs', {
    method: 'POST',
    headers: authHeaders,
    body: form,
  });
  if (created.res.status !== 202 || !created.body?.id) {
    throw new Error(`Job create failed (${created.res.status}): ${JSON.stringify(created.body)}`);
  }
  const jobId = created.body.id;
  console.log(`  queued job #${jobId}`);

  let detail = null;
  for (let i = 0; i < 60; i++) {
    await new Promise((r) => setTimeout(r, 500));
    const res = await jsonRequest(`/api/jobs/${jobId}`, { headers: authHeaders });
    detail = res.body;
    if (detail?.status === 'Completed' || detail?.status === 'Failed') break;
  }
  if (detail?.status !== 'Completed') {
    throw new Error(`Job did not complete (status: ${detail?.status})`);
  }
  const file = detail.files[0];
  console.log(`  file: ${file.originalName} rows=${file.rows} errors=${file.errors} readiness=${file.readiness}%`);

  for (const kind of ['corrected', 'report']) {
    const res = await fetch(`${base}/api/jobs/${jobId}/download/${file.id}?kind=${kind}`, { headers: authHeaders });
    if (!res.ok) throw new Error(`Download ${kind} failed with ${res.status}`);
    const buf = Buffer.from(await res.arrayBuffer());
    if (!buf.length) throw new Error(`Download ${kind} was empty`);
    console.log(`  ${kind}: ${buf.length} bytes`);
  }

  console.log('\nSMOKE TEST PASSED');
} catch (err) {
  console.error('\nSMOKE TEST FAILED');
  console.error(err?.stack || err);
  process.exitCode = 1;
} finally {
  if (child) {
    child.kill();
    await new Promise((r) => setTimeout(r, 500));
  }
}

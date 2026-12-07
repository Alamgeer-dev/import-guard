#!/usr/bin/env node
/* End-to-end smoke test for the /admin console API.
 *
 * The script starts its own API instance (SQLite + filesystem storage) with an
 * admin allowlist, then exercises analytics, account management, jobs,
 * settings and the audit log. It never touches the production database.
 *
 *   npm run admin:smoke
 */
import { spawn } from 'node:child_process';
import { rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const backendRoot = path.resolve(here, '..');
const port = Number(process.env.ADMIN_SMOKE_PORT || 5085);
const base = `http://localhost:${port}`;
const stamp = Date.now();
const adminEmail = `owner-${stamp}@example.com`;
const userEmail = `user-${stamp}@example.com`;
const password = 'AdminSmoke123!';
const dbPath = path.join(os.tmpdir(), `importguard-admin-smoke-${stamp}.db`);

const chrome = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36';

let child = null;
let failures = 0;

function log(step) {
  console.log(`\n${step}`);
}

function check(condition, message) {
  if (condition) {
    console.log(`  ok   ${message}`);
    return;
  }
  failures += 1;
  console.error(`  FAIL ${message}`);
}

async function jsonRequest(pathname, options = {}) {
  const res = await fetch(`${base}${pathname}`, options);
  const text = await res.text();
  let body = null;
  try { body = text ? JSON.parse(text) : null; } catch { body = text; }
  return { res, body };
}

const json = (method, payload, headers = {}) => ({
  method,
  headers: { 'Content-Type': 'application/json', ...headers },
  body: JSON.stringify(payload),
});

async function waitForApi() {
  for (let i = 0; i < 80; i += 1) {
    try {
      const res = await fetch(`${base}/api`);
      if (res.ok) return;
    } catch { /* not ready yet */ }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`API did not become ready at ${base}`);
}

async function register(email) {
  const { res, body } = await jsonRequest('/api/auth/register', json('POST', { email, password }));
  if (res.status !== 200 || !body?.token) {
    throw new Error(`Register ${email} failed (${res.status}): ${JSON.stringify(body)}`);
  }
  return body;
}

try {
  child = spawn(process.execPath, ['src/index.js'], {
    cwd: backendRoot,
    env: {
      ...process.env,
      PORT: String(port),
      DB_PATH: dbPath,
      ADMIN_EMAILS: adminEmail,
      ANALYTICS_RETENTION_DAYS: '180',
      JWT_SECRET: 'admin-smoke-secret',
    },
    stdio: 'ignore',
  });
  await waitForApi();

  log('[1/8] Public site config');
  const config = await jsonRequest('/api/site/config');
  check(config.res.status === 200, 'GET /api/site/config responds');
  check(config.body?.announcement?.enabled === false, 'announcement starts disabled');

  log('[2/8] Analytics capture');
  for (let i = 0; i < 2; i += 1) {
    const hit = await jsonRequest('/api/analytics/pageview', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'User-Agent': chrome },
      body: JSON.stringify({ path: '/pricing?utm=x', referrer: 'https://www.google.com/search?q=csv' }),
    });
    check(hit.res.status === 204, `page view #${i + 1} accepted`);
  }
  const bot = await jsonRequest('/api/analytics/pageview', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'User-Agent': 'Googlebot/2.1' },
    body: JSON.stringify({ path: '/' }),
  });
  check(bot.res.status === 204, 'bot page view is accepted but ignored');
  const adminView = await jsonRequest('/api/analytics/pageview', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'User-Agent': chrome },
    body: JSON.stringify({ path: '/admin' }),
  });
  check(adminView.res.status === 204, 'admin page view is accepted but ignored');

  const csv = 'Title,Handle,Variant SKU,Variant Price\nWidget,widget,SKU-1,19.99\nBad,bad,SKU-1,much\n';
  await jsonRequest('/api/tools/validate', json('POST', { text: csv, platform: 'shopify' }));
  await new Promise((resolve) => setTimeout(resolve, 400));

  log('[3/8] Admin identity + access control');
  const admin = await register(adminEmail);
  check(admin.isAdmin === true, 'allowlisted account is flagged as admin');
  const adminHeaders = { Authorization: `Bearer ${admin.token}` };

  const normal = await register(userEmail);
  check(normal.isAdmin === false, 'normal account is not an admin');
  const userHeaders = { Authorization: `Bearer ${normal.token}` };

  const denied = await jsonRequest('/api/admin/overview', { headers: userHeaders });
  check(denied.res.status === 403, 'non-admin receives 403');
  const anonymous = await jsonRequest('/api/admin/overview');
  check(anonymous.res.status === 401, 'anonymous receives 401');

  log('[4/8] Overview + analytics');
  const overview = await jsonRequest('/api/admin/overview', { headers: adminHeaders });
  check(overview.res.status === 200, 'GET /api/admin/overview responds');
  const totals = overview.body?.totals ?? {};
  check(totals.users === 2, 'overview counts both accounts');
  check(totals.pageViews === 2, 'bot and admin page views were not counted');
  check(totals.toolCalls >= 1, 'tool usage was recorded');
  check(overview.body?.system?.adminCount === 1, 'system shows one admin');
  check(Array.isArray(overview.body?.traffic?.series) && overview.body.traffic.series.length === 14, '14 day traffic series');

  const analytics = await jsonRequest('/api/admin/analytics?days=7', { headers: adminHeaders });
  check(analytics.res.status === 200, 'GET /api/admin/analytics responds');
  const a = analytics.body ?? {};
  check(a.traffic?.views === 2, 'analytics counts 2 page views');
  check(a.topPages?.[0]?.path === '/pricing', 'query string is stripped from tracked paths');
  check(a.referrers?.[0]?.source === 'google.com', 'referrer host is recorded');
  check(a.devices?.some((row) => row.device === 'desktop'), 'device is derived from the user agent');
  check(a.browsers?.some((row) => row.browser === 'Chrome'), 'browser is derived from the user agent');
  check(a.tools?.some((row) => row.tool === 'validate' && row.calls >= 1), 'validate tool events are aggregated');
  check(Array.isArray(a.countries), 'country breakdown is returned');

  log('[5/8] Users management');
  const users = await jsonRequest(`/api/admin/users?search=${stamp}`, { headers: adminHeaders });
  check(users.res.status === 200 && users.body.length === 2, 'user search returns the two accounts');

  const normalId = users.body.find((u) => u.email === userEmail)?.id;
  const adminId = users.body.find((u) => u.email === adminEmail)?.id;
  const plan = await jsonRequest(`/api/admin/users/${normalId}`, json('PATCH', { plan: 'Pro' }, adminHeaders));
  check(plan.res.status === 200, 'plan can be changed to Pro');
  const suspend = await jsonRequest(`/api/admin/users/${normalId}`, json('PATCH', { disabled: true }, adminHeaders));
  check(suspend.res.status === 200, 'account can be suspended');

  const suspendedLogin = await jsonRequest('/api/auth/login', json('POST', { email: userEmail, password }));
  check(suspendedLogin.res.status === 403, 'suspended account cannot sign in');
  const suspendedJobs = await jsonRequest('/api/jobs', { headers: userHeaders });
  check(suspendedJobs.res.status === 403, 'existing token stops working for a suspended account');

  const selfSuspend = await jsonRequest(`/api/admin/users/${adminId}`, json('PATCH', { disabled: true }, adminHeaders));
  check(selfSuspend.res.status === 400, 'admin cannot suspend their own account');

  const unsuspend = await jsonRequest(`/api/admin/users/${normalId}`, json('PATCH', { disabled: false }, adminHeaders));
  check(unsuspend.res.status === 200, 'account can be re-enabled');
  const enabledLogin = await jsonRequest('/api/auth/login', json('POST', { email: userEmail, password }));
  check(enabledLogin.res.status === 200, 're-enabled account can sign in again');

  log('[6/8] Jobs management');
  const form = new FormData();
  form.append('platform', 'shopify');
  form.append('files', new Blob([csv], { type: 'text/csv' }), 'admin-smoke.csv');
  const created = await jsonRequest('/api/jobs', {
    method: 'POST',
    headers: { Authorization: `Bearer ${enabledLogin.body.token}` },
    body: form,
  });
  check(created.res.status === 202, 'suspended user can create a job after re-enabling');
  const jobId = created.body?.id;

  let job = null;
  for (let i = 0; i < 40 && jobId; i += 1) {
    await new Promise((resolve) => setTimeout(resolve, 250));
    const detail = await jsonRequest(`/api/admin/jobs`, { headers: adminHeaders });
    job = detail.body?.find((row) => row.id === jobId);
    if (job && (job.status === 'Completed' || job.status === 'Failed')) break;
  }
  check(job?.status === 'Completed', 'admin job list shows the completed job');

  const retry = await jsonRequest(`/api/admin/jobs/${jobId}/retry`, { method: 'POST', headers: adminHeaders });
  check(retry.res.status === 202, 'job can be retried');
  await new Promise((resolve) => setTimeout(resolve, 1500));

  const removeJob = await jsonRequest(`/api/admin/jobs/${jobId}`, { method: 'DELETE', headers: adminHeaders });
  check(removeJob.res.status === 200, 'job and its files can be deleted');

  log('[7/8] Site settings');
  const saved = await jsonRequest('/api/admin/settings', json('PUT', {
    announcement_enabled: true,
    announcement_message: 'Admin smoke announcement',
    announcement_tone: 'warning',
    maintenance_enabled: false,
    maintenance_message: '',
  }, adminHeaders));
  check(saved.res.status === 200, 'settings can be saved');
  check(saved.body?.announcement?.enabled === true, 'announcement is enabled');
  check(saved.body?.announcement?.tone === 'warning', 'announcement tone is stored');

  const liveConfig = await jsonRequest('/api/site/config');
  check(liveConfig.body?.announcement?.message === 'Admin smoke announcement', 'public config reflects the announcement');

  await jsonRequest('/api/admin/settings', json('PUT', {
    announcement_enabled: false,
    announcement_message: '',
  }, adminHeaders));
  const offConfig = await jsonRequest('/api/site/config');
  check(offConfig.body?.announcement?.enabled === false, 'announcement can be switched off');

  log('[8/8] Audit log + cleanup + deletion');
  const audit = await jsonRequest('/api/admin/audit', { headers: adminHeaders });
  check(audit.res.status === 200 && audit.body.length >= 4, 'audit log records admin actions');
  check(audit.body.some((row) => row.action === 'settings.update'), 'settings changes are audited');
  check(audit.body.some((row) => row.action === 'user.update'), 'user changes are audited');

  const cleanup = await jsonRequest('/api/admin/cleanup', { method: 'POST', headers: adminHeaders });
  check(cleanup.res.status === 200, 'storage cleanup endpoint responds');

  const deleteUser = await jsonRequest(`/api/admin/users/${normalId}`, { method: 'DELETE', headers: adminHeaders });
  check(deleteUser.res.status === 200, 'user can be deleted');
  const deleteAdmin = await jsonRequest(`/api/admin/users/${adminId}`, { method: 'DELETE', headers: adminHeaders });
  check(deleteAdmin.res.status === 400, 'admin account cannot be deleted');

  const empty = await jsonRequest(`/api/admin/users?search=${stamp}`, { headers: adminHeaders });
  check(empty.body.length === 1, 'deleted user is gone from the list');

  if (failures) throw new Error(`${failures} check(s) failed`);
  console.log('\nADMIN SMOKE TEST PASSED');
} catch (err) {
  console.error('\nADMIN SMOKE TEST FAILED');
  console.error(err?.stack || err);
  process.exitCode = 1;
} finally {
  if (child) {
    child.kill();
    await new Promise((resolve) => setTimeout(resolve, 600));
  }
  for (const suffix of ['', '-wal', '-shm']) {
    try { rmSync(`${dbPath}${suffix}`, { force: true }); } catch { /* locked on Windows */ }
  }
}

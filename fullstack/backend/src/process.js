/* Shared background work: job processing and temporary-file cleanup.
 * Uses only the injected db + storage adapters, so it runs on local Node and
 * Cloudflare Workers.
 */
import { analyze, looksBinary, stringify, table } from './engine.js';

const encoder = new TextEncoder();
const decoder = new TextDecoder('utf-8');

function decodeUpload(bytes) {
  if (!bytes || bytes.length < 2) return decoder.decode(bytes || new Uint8Array());
  const u = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  if (u[0] === 0xFF && u[1] === 0xFE) return new TextDecoder('utf-16le').decode(u);
  if (u[0] === 0xFE && u[1] === 0xFF) return new TextDecoder('utf-16be').decode(u);
  return decoder.decode(u);
}

export async function runJob(jobId, { db, storage }) {
  const job = await db.getJobById(jobId);
  if (!job) return;

  await db.saveJobStatus(jobId, 'Running', null, null);
  const files = await db.getRawFiles(jobId);

  for (const file of files) {
    try {
      if (!file.original_file) throw new Error('The uploaded file was not stored.');
      const bytes = await storage.get(file.original_file);
      if (!bytes) throw new Error('The uploaded file could not be read.');

      const text = decodeUpload(bytes);
      if (looksBinary(text)) {
        throw new Error('This file looks like a binary file, not CSV or TSV text. Export it as CSV or TSV first.');
      }
      const parsed = table(text);
      const result = analyze(parsed, job.platform);

      const correctedRef = await storage.put(
        `${jobId}/${file.id}_corrected.csv`,
        encoder.encode(result.correctedCsv),
        'text/csv; charset=utf-8',
      );
      const reportRef = await storage.put(
        `${jobId}/${file.id}_report.csv`,
        encoder.encode(buildReport(result)),
        'text/csv; charset=utf-8',
      );

      await db.saveFileResult(file.id, {
        status: 'Completed',
        rows: result.rows,
        errors: result.errors,
        warnings: result.warnings,
        readiness: result.readiness,
        correctedFile: correctedRef,
        reportFile: reportRef,
      });
    } catch (err) {
      console.error(`File ${file.id} in job ${jobId} failed:`, err);
      await db.saveFileResult(file.id, {
        status: 'Failed',
        rows: 0,
        errors: 0,
        warnings: 0,
        readiness: 0,
        errorMessage: err?.message || String(err),
      });
    }
  }

  const refreshed = await db.getRawFiles(jobId);
  const allFailed = refreshed.length > 0 && refreshed.every((f) => f.status === 'Failed');
  await db.saveJobStatus(jobId, allFailed ? 'Failed' : 'Completed', new Date().toISOString(), null);
}

function buildReport(result) {
  const summary = [
    `# ImportGuard diagnostic report \u2014 ${result.profile}`,
    `# Rows: ${result.rows} | Errors: ${result.errors} | Warnings: ${result.warnings} | Ready: ${result.readiness}%`,
  ].join('\r\n');
  const rows = result.issues.map((i) => [i.severity, i.type, i.row, i.column, i.message, i.value]);
  const body = stringify(['severity', 'check', 'row', 'column', 'message', 'value'], rows);
  return `${summary}\r\n${body}`;
}

export async function runCleanup({ db, storage, retentionHours = 24, analyticsRetentionDays = 180 }) {
  const cutoff = new Date(Date.now() - Number(retentionHours) * 60 * 60 * 1000).toISOString();
  const files = await db.expiredFiles(cutoff);

  for (const file of files) {
    for (const ref of [file.original_file, file.corrected_file, file.report_file]) {
      if (ref) await storage.delete(ref);
    }
    await db.clearStoredFiles(file.id);
  }

  const analyticsCutoff = new Date(
    Date.now() - Number(analyticsRetentionDays) * 24 * 60 * 60 * 1000,
  ).toISOString();
  try {
    await db.deleteOldAnalytics(analyticsCutoff);
  } catch { /* analytics cleanup is best effort */ }

  if (files.length) {
    console.log(`Cleaned up temporary files for ${files.length} job file(s).`);
  }
  return files.length;
}

import path from 'node:path';
import { analyze, stringify, table } from './engine.js';
import {
  clearStoredFiles,
  expiredFiles,
  getJobById,
  getRawFiles,
  saveFileResult,
  saveJobStatus,
} from './db.js';
import {
  correctedPath,
  readOriginal,
  removeEmptyJobDirs,
  removeJobFiles,
  reportPath,
  writeText,
} from './storage.js';

const queue = [];
let running = false;

export function enqueue(jobId) {
  queue.push(Number(jobId));
  if (!running) void drain();
}

async function drain() {
  running = true;
  try {
    while (queue.length) {
      const jobId = queue.shift();
      try {
        await processJob(jobId);
      } catch (err) {
        console.error(`Job ${jobId} failed unexpectedly:`, err);
        try {
          saveJobStatus(jobId, 'Failed', new Date().toISOString(), err?.message || String(err));
        } catch {
          /* ignore */
        }
      }
    }
  } finally {
    running = false;
    if (queue.length) void drain();
  }
}

async function processJob(jobId) {
  const job = getJobById(jobId);
  if (!job) return;

  saveJobStatus(jobId, 'Running', null, null);
  const files = getRawFiles(jobId);

  for (const file of files) {
    try {
      const text = await readOriginal(jobId, file.id);
      const parsed = table(text);
      const result = analyze(parsed, job.platform);

      const corrected = correctedPath(jobId, file.id);
      const report = reportPath(jobId, file.id);
      await writeText(corrected, result.correctedCsv);
      await writeText(report, buildReport(result));

      saveFileResult(file.id, {
        status: 'Completed',
        rows: result.rows,
        errors: result.errors,
        warnings: result.warnings,
        readiness: result.readiness,
        correctedFile: path.basename(corrected),
        reportFile: path.basename(report),
      });
    } catch (err) {
      console.error(`File ${file.id} in job ${jobId} failed:`, err);
      saveFileResult(file.id, {
        status: 'Failed',
        rows: 0,
        errors: 0,
        warnings: 0,
        readiness: 0,
        errorMessage: err?.message || String(err),
      });
    }
  }

  const refreshed = getRawFiles(jobId);
  const allFailed = refreshed.length > 0 && refreshed.every((f) => f.status === 'Failed');
  saveJobStatus(jobId, allFailed ? 'Failed' : 'Completed', new Date().toISOString(), null);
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

export function startCleanup(retentionHours = 24) {
  const run = () => {
    try {
      cleanup(retentionHours);
    } catch (err) {
      console.error('Temporary file cleanup failed:', err);
    }
  };
  run();
  const timer = setInterval(run, 60 * 60 * 1000);
  timer.unref();
  return timer;
}

function cleanup(retentionHours) {
  const cutoff = new Date(Date.now() - retentionHours * 60 * 60 * 1000).toISOString();
  const files = expiredFiles(cutoff);
  for (const file of files) {
    removeJobFiles(file.jobId, file.id);
    clearStoredFiles(file.id);
  }
  if (files.length) {
    console.log(`Cleaned up temporary files for ${files.length} job file(s).`);
  }
  removeEmptyJobDirs();
}

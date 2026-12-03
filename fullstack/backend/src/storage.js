import { mkdirSync, existsSync, unlinkSync, readdirSync, rmdirSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { dataRoot } from './db.js';

export const jobsRoot = path.join(dataRoot, 'jobs');
mkdirSync(jobsRoot, { recursive: true });

export function jobDir(jobId) {
  const dir = path.join(jobsRoot, String(jobId));
  mkdirSync(dir, { recursive: true });
  return dir;
}

export const originalPath = (jobId, fileId) => path.join(jobDir(jobId), `${fileId}.csv`);
export const correctedPath = (jobId, fileId) => path.join(jobDir(jobId), `${fileId}_corrected.csv`);
export const reportPath = (jobId, fileId) => path.join(jobDir(jobId), `${fileId}_report.csv`);

export async function saveOriginal(jobId, fileId, buffer) {
  await writeFile(originalPath(jobId, fileId), buffer);
}

export async function readOriginal(jobId, fileId) {
  return readFile(originalPath(jobId, fileId), 'utf8');
}

export async function writeText(filePath, text) {
  await writeFile(filePath, text, 'utf8');
}

export function removeIfExists(filePath) {
  try {
    if (existsSync(filePath)) unlinkSync(filePath);
  } catch {
    /* best effort */
  }
}

export function removeJobFiles(jobId, fileId) {
  removeIfExists(originalPath(jobId, fileId));
  removeIfExists(correctedPath(jobId, fileId));
  removeIfExists(reportPath(jobId, fileId));
}

export function removeEmptyJobDirs() {
  for (const entry of readdirSync(jobsRoot, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const dir = path.join(jobsRoot, entry.name);
    try {
      if (readdirSync(dir).length === 0) rmDir(dir);
    } catch {
      /* ignore */
    }
  }
}

function rmDir(dir) {
  try {
    rmdirSync(dir);
  } catch {
    /* ignore */
  }
}

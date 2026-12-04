declare global {
  interface Window {
    __IG_API_BASE__?: string;
  }
}

/**
 * Resolve the API origin for the current deployment.
 *
 * Priority:
 * 1. `window.__IG_API_BASE__` written by `scripts/write-config.mjs` at build
 *    time (normally empty for the single-Worker deployment).
 * 2. Local development falls back to the Hono dev server.
 * 3. Everywhere else uses same-origin `/api`, because the Worker serves both
 *    the Angular app and the API.
 */
function resolveApiBase(): string {
  if (typeof window !== 'undefined') {
    const runtime = window.__IG_API_BASE__;
    if (typeof runtime === 'string' && runtime.trim()) {
      return runtime.trim().replace(/\/+$/, '');
    }
    const host = window.location.hostname;
    if (host === 'localhost' || host === '127.0.0.1') {
      return 'http://localhost:5080';
    }
    return '';
  }
  return 'http://localhost:5080';
}

export const API_BASE = resolveApiBase();

export interface AnalysisIssue {
  severity: 'error' | 'warning';
  type: string;
  row: string;
  column: string;
  message: string;
  value: string;
}

export interface AnalysisResult {
  rows: number;
  errors: number;
  warnings: number;
  fixedCells: number;
  readiness: number;
  profile: string;
  issues: AnalysisIssue[];
  correctedCsv: string;
}

export interface MapResult {
  sourceHeaders: string[];
  targets: string[];
  mapping: Record<string, string>;
  headers: string[];
  rows: string[][];
  total: number;
  csv: string;
}

export interface TypeColumn {
  name: string;
  detected: string;
  filled: number;
  example: string;
  issue: string;
  fixable: boolean;
}

export interface TypeResult {
  columns: TypeColumn[];
  csv: string;
}

export interface AuthUser {
  token: string;
  email: string;
  plan: string;
}

export interface JobFileInfo {
  id: number;
  originalName: string;
  status: string;
  rows: number;
  errors: number;
  warnings: number;
  readiness: number;
  errorMessage?: string;
}

export interface JobInfo {
  id: number;
  platform: string;
  status: string;
  createdAt: string;
  completedAt?: string;
  errorMessage?: string;
  files: JobFileInfo[];
}

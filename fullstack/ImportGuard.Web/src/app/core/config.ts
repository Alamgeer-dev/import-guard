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
 * 2. Same-origin `/api`, because the Worker serves both the Angular app and the
 *    API. The Angular dev server proxies `/api` to the local Hono API.
 */
function resolveApiBase(): string {
  if (typeof window !== 'undefined') {
    const runtime = window.__IG_API_BASE__;
    if (typeof runtime === 'string' && runtime.trim()) {
      return runtime.trim().replace(/\/+$/, '');
    }
    return '';
  }
  return '';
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

export interface GoogleAuthConfig {
  enabled: boolean;
  clientId: string | null;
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

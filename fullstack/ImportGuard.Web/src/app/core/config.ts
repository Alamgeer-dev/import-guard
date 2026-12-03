export const API_BASE = 'http://localhost:5080';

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

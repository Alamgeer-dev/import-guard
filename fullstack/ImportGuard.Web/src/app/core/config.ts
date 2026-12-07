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
  isAdmin?: boolean;
  createdAt?: string;
}

/* ---------------- admin ---------------- */

export interface AdminTotals {
  users: number;
  proUsers: number;
  suspendedUsers: number;
  newUsers: number;
  jobs: number;
  files: number;
  rowsProcessed: number;
  errors: number;
  warnings: number;
  completed: number;
  failed: number;
  active: number;
  toolCalls: number;
  pageViews: number;
  visitors: number;
  storageBytes: number;
}

export interface AdminPlatformCount {
  platform: string;
  count: number;
}

export interface AdminUser {
  id: number;
  email: string;
  plan: string;
  disabled: number;
  createdAt: string;
  jobs: number;
  lastJobAt?: string | null;
}

export interface AdminJob {
  id: number;
  userId?: number;
  platform: string;
  status: string;
  createdAt: string;
  completedAt?: string | null;
  errorMessage?: string | null;
  userEmail?: string;
  files: number;
  rowsProcessed: number;
  errors: number;
  warnings: number;
}

export interface AdminTrafficPoint {
  date: string;
  views: number;
  visitors: number;
}

export interface AdminTraffic {
  days: number;
  since: string;
  views: number;
  visitors: number;
  prevViews: number;
  prevVisitors: number;
  todayViews: number;
  todayVisitors: number;
  series: AdminTrafficPoint[];
}

export interface AdminAuditEntry {
  id: number;
  adminEmail: string;
  action: string;
  target?: string | null;
  detail?: string | null;
  createdAt: string;
}

export interface AdminSystem {
  database: string;
  storage: string;
  retentionHours: number;
  analyticsRetentionDays: number;
  googleSignIn: boolean;
  adminCount: number;
  freeMaxFiles: number;
  freeMaxBytes: number;
  proMaxFiles: number;
  proMaxBytes: number;
}

export interface AdminOverview {
  totals: AdminTotals;
  traffic: AdminTraffic;
  platformCounts: AdminPlatformCount[];
  recentUsers: AdminUser[];
  recentJobs: AdminJob[];
  audit: AdminAuditEntry[];
  settings: Record<string, string>;
  system: AdminSystem;
  generatedAt: string;
}

export interface AdminTopPage {
  path: string;
  views: number;
  visitors: number;
}

export interface AdminSourceCount {
  source: string;
  views: number;
}

export interface AdminCountryCount {
  country: string;
  views: number;
}

export interface AdminDeviceCount {
  device: string;
  views: number;
}

export interface AdminBrowserCount {
  browser: string;
  views: number;
}

export interface AdminToolStat {
  tool: string;
  calls: number;
  rows: number;
  errors: number;
  warnings: number;
}

export interface AdminFunnel {
  signups: number;
  jobs: number;
  toolCalls: number;
}

export interface AdminAnalytics {
  days: number;
  traffic: AdminTraffic;
  topPages: AdminTopPage[];
  referrers: AdminSourceCount[];
  countries: AdminCountryCount[];
  devices: AdminDeviceCount[];
  browsers: AdminBrowserCount[];
  tools: AdminToolStat[];
  funnel: AdminFunnel;
}

export interface AdminSettingsValues {
  announcement_enabled: string;
  announcement_message: string;
  announcement_tone: string;
  maintenance_enabled: string;
  maintenance_message: string;
}

export interface AdminSettings {
  values: AdminSettingsValues;
  announcement: { enabled: boolean; message: string; tone: string };
  maintenance: { enabled: boolean; message: string };
}

export interface SiteConfig {
  announcement: { enabled: boolean; message: string; tone: string };
  maintenance: { enabled: boolean; message: string };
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

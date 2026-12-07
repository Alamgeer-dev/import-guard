import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ApiService } from '../core/api.service';
import { AuthService } from '../core/auth.service';
import {
  AdminAnalytics,
  AdminAuditEntry,
  AdminJob,
  AdminOverview,
  AdminSettings,
  AdminSettingsValues,
  AdminTrafficPoint,
  AdminUser,
} from '../core/config';
import { ToastService } from '../core/toast.service';

type AdminTab = 'overview' | 'analytics' | 'users' | 'jobs' | 'settings' | 'audit';

interface TabItem {
  id: AdminTab;
  label: string;
  icon: string;
}

@Component({
  selector: 'app-admin',
  imports: [RouterLink, DatePipe, DecimalPipe],
  templateUrl: './admin.page.html',
  styleUrl: './admin.page.css',
})
export class AdminPage {
  readonly tab = signal<AdminTab>('overview');
  readonly overview = signal<AdminOverview | null>(null);
  readonly analytics = signal<AdminAnalytics | null>(null);
  readonly users = signal<AdminUser[]>([]);
  readonly jobs = signal<AdminJob[]>([]);
  readonly settings = signal<AdminSettings | null>(null);
  readonly settingsDraft = signal<AdminSettingsValues | null>(null);
  readonly audit = signal<AdminAuditEntry[]>([]);

  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly error = signal('');
  readonly search = signal('');
  readonly jobStatus = signal('');
  readonly range = signal(30);
  readonly busyId = signal<number | null>(null);
  readonly user = inject(AuthService).user;

  readonly tabs: TabItem[] = [
    { id: 'overview', label: 'Overview', icon: '◎' },
    { id: 'analytics', label: 'Analytics', icon: '▤' },
    { id: 'users', label: 'Users', icon: '☷' },
    { id: 'jobs', label: 'Jobs', icon: '⇅' },
    { id: 'settings', label: 'Site settings', icon: '⚙' },
    { id: 'audit', label: 'Audit log', icon: '◷' },
  ];

  readonly title = computed(() => {
    const found = this.tabs.find(item => item.id === this.tab());
    return found ? found.label : 'Admin';
  });

  readonly subtitle = computed(() => {
    switch (this.tab()) {
      case 'analytics':
        return 'Traffic, sources, countries and tool usage for the public site.';
      case 'users':
        return 'Search accounts, change plans, suspend access or remove an account.';
      case 'jobs':
        return 'Inspect bulk validation jobs, retry failures and clean up temporary files.';
      case 'settings':
        return 'Announcement banner, maintenance notice and runtime configuration.';
      case 'audit':
        return 'Every destructive or configuration action performed from this console.';
      default:
        return 'A single control surface for traffic, accounts, jobs and site health.';
    }
  });

  readonly chartViews = computed(() =>
    this.overview()?.traffic.series.map(point => point.views) ?? [],
  );
  readonly chartVisitors = computed(() =>
    this.overview()?.traffic.series.map(point => point.visitors) ?? [],
  );
  readonly generatedLabel = computed(() => {
    const at = this.overview()?.generatedAt;
    return at ? `Snapshot ${new Date(at).toLocaleString()}` : '';
  });

  private readonly api = inject(ApiService);
  private readonly toast = inject(ToastService);

  constructor() {
    this.loadOverview();
  }

  setTab(tab: AdminTab): void {
    this.tab.set(tab);
    this.error.set('');

    if (tab === 'overview' && !this.overview()) this.loadOverview();
    if (tab === 'analytics' && !this.analytics()) this.loadAnalytics(this.range());
    if (tab === 'users' && !this.users().length) this.loadUsers();
    if (tab === 'jobs' && !this.jobs().length) this.loadJobs(this.jobStatus());
    if (tab === 'settings') this.loadSettings();
    if (tab === 'audit') this.loadAudit();
  }

  refresh(): void {
    switch (this.tab()) {
      case 'analytics':
        this.loadAnalytics(this.range());
        break;
      case 'users':
        this.loadUsers();
        break;
      case 'jobs':
        this.loadJobs(this.jobStatus());
        break;
      case 'settings':
        this.loadSettings();
        break;
      case 'audit':
        this.loadAudit();
        break;
      default:
        this.loadOverview();
    }
  }

  loadOverview(): void {
    this.loading.set(true);
    this.error.set('');
    this.api.adminOverview().subscribe({
      next: data => {
        this.overview.set(data);
        this.loading.set(false);
      },
      error: err => this.fail(err),
    });
  }

  loadAnalytics(days: number): void {
    this.range.set(days);
    this.loading.set(true);
    this.error.set('');
    this.api.adminAnalytics(days).subscribe({
      next: data => {
        this.analytics.set(data);
        this.loading.set(false);
      },
      error: err => this.fail(err),
    });
  }

  loadUsers(): void {
    this.loading.set(true);
    this.error.set('');
    this.api.adminUsers(this.search()).subscribe({
      next: data => {
        this.users.set(data);
        this.loading.set(false);
      },
      error: err => this.fail(err),
    });
  }

  loadJobs(status = this.jobStatus()): void {
    this.jobStatus.set(status);
    this.loading.set(true);
    this.error.set('');
    this.api.adminJobs(status).subscribe({
      next: data => {
        this.jobs.set(data);
        this.loading.set(false);
      },
      error: err => this.fail(err),
    });
  }

  loadSettings(): void {
    this.loading.set(true);
    this.error.set('');
    this.api.adminSettings().subscribe({
      next: data => {
        this.applySettings(data);
        this.loading.set(false);
      },
      error: err => this.fail(err),
    });
  }

  loadAudit(): void {
    this.loading.set(true);
    this.error.set('');
    this.api.adminAudit().subscribe({
      next: data => {
        this.audit.set(data);
        this.loading.set(false);
      },
      error: err => this.fail(err),
    });
  }

  updatePlan(user: AdminUser, plan: string): void {
    if (plan === user.plan) return;
    this.busyId.set(user.id);
    this.api.adminUpdateUser(user.id, { plan }).subscribe({
      next: () => {
        this.users.update(list => list.map(item => (item.id === user.id ? { ...item, plan } : item)));
        this.busyId.set(null);
        this.toast.show(`${user.email} moved to the ${plan} plan.`);
      },
      error: err => {
        this.busyId.set(null);
        this.toast.show(this.messageFrom(err));
      },
    });
  }

  toggleDisabled(user: AdminUser): void {
    const disabled = !user.disabled;
    this.busyId.set(user.id);
    this.api.adminUpdateUser(user.id, { disabled }).subscribe({
      next: () => {
        this.users.update(list =>
          list.map(item => (item.id === user.id ? { ...item, disabled: disabled ? 1 : 0 } : item)),
        );
        this.busyId.set(null);
        this.toast.show(`${user.email} ${disabled ? 'suspended' : 're-enabled'}.`);
      },
      error: err => {
        this.busyId.set(null);
        this.toast.show(this.messageFrom(err));
      },
    });
  }

  deleteUser(user: AdminUser): void {
    if (!window.confirm(`Delete ${user.email} and all of their jobs? This cannot be undone.`)) return;
    this.busyId.set(user.id);
    this.api.adminDeleteUser(user.id).subscribe({
      next: () => {
        this.users.update(list => list.filter(item => item.id !== user.id));
        this.busyId.set(null);
        this.toast.show(`${user.email} was deleted.`);
      },
      error: err => {
        this.busyId.set(null);
        this.toast.show(this.messageFrom(err));
      },
    });
  }

  retryJob(job: AdminJob): void {
    this.busyId.set(job.id);
    this.api.adminRetryJob(job.id).subscribe({
      next: () => {
        this.jobs.update(list =>
          list.map(item =>
            item.id === job.id
              ? { ...item, status: 'Queued', completedAt: null, errorMessage: null, errors: 0, warnings: 0 }
              : item,
          ),
        );
        this.busyId.set(null);
        this.toast.show(`Job #${job.id} queued again.`);
      },
      error: err => {
        this.busyId.set(null);
        this.toast.show(this.messageFrom(err));
      },
    });
  }

  deleteJob(job: AdminJob): void {
    if (!window.confirm(`Delete job #${job.id} and its temporary files?`)) return;
    this.busyId.set(job.id);
    this.api.adminDeleteJob(job.id).subscribe({
      next: () => {
        this.jobs.update(list => list.filter(item => item.id !== job.id));
        this.busyId.set(null);
        this.toast.show(`Job #${job.id} was deleted.`);
      },
      error: err => {
        this.busyId.set(null);
        this.toast.show(this.messageFrom(err));
      },
    });
  }

  cleanup(): void {
    this.loading.set(true);
    this.api.adminCleanup().subscribe({
      next: result => {
        this.loading.set(false);
        this.toast.show(`Cleanup finished. ${result.files} expired file(s) removed.`);
        this.loadOverview();
      },
      error: err => this.fail(err),
    });
  }

  settingsEnabled(key: 'announcement_enabled' | 'maintenance_enabled'): boolean {
    return this.settingsDraft()?.[key] === '1';
  }

  setSetting(key: keyof AdminSettingsValues, value: string): void {
    const draft = this.settingsDraft();
    if (!draft) return;
    this.settingsDraft.set({ ...draft, [key]: value });
  }

  toggleSetting(key: 'announcement_enabled' | 'maintenance_enabled', checked: boolean): void {
    this.setSetting(key, checked ? '1' : '0');
  }

  saveSettings(event: Event): void {
    event.preventDefault();
    const draft = this.settingsDraft();
    if (!draft) return;

    this.saving.set(true);
    this.api.adminSaveSettings(draft).subscribe({
      next: data => {
        this.applySettings(data);
        this.saving.set(false);
        this.toast.show('Site settings saved.');
      },
      error: err => {
        this.saving.set(false);
        this.toast.show(this.messageFrom(err));
      },
    });
  }

  values(series: AdminTrafficPoint[], key: 'views' | 'visitors'): number[] {
    return series.map(point => point[key]);
  }

  linePath(values: number[]): string {
    if (!values.length) return '';
    const max = Math.max(1, ...values);
    const step = values.length > 1 ? 600 / (values.length - 1) : 600;
    return values
      .map((value, index) => {
        const x = (index * step).toFixed(1);
        const y = (168 - (value / max) * 148).toFixed(1);
        return `${index === 0 ? 'M' : 'L'}${x},${y}`;
      })
      .join(' ');
  }

  areaPath(values: number[]): string {
    const line = this.linePath(values);
    return line ? `${line} L600,180 L0,180 Z` : '';
  }

  barWidth(value: number, max: number): string {
    if (!max) return '0%';
    return `${Math.max(2, Math.round((value / max) * 100))}%`;
  }

  maxValue(values: Array<{ views: number }> | undefined): number {
    return Math.max(1, ...(values ?? []).map(item => item.views));
  }

  maxToolCalls(values: Array<{ calls: number }> | undefined): number {
    return Math.max(1, ...(values ?? []).map(item => item.calls));
  }

  delta(now: number, previous: number): string {
    if (!previous) return now ? 'new' : '0%';
    const change = ((now - previous) / previous) * 100;
    return `${change >= 0 ? '+' : ''}${change.toFixed(0)}%`;
  }

  deltaClass(now: number, previous: number): string {
    if (!previous) return now ? 'up' : 'flat';
    return now >= previous ? 'up' : 'down';
  }

  fmtBytes(bytes: number): string {
    const value = Number(bytes) || 0;
    if (value < 1024) return `${value} B`;
    if (value < 1024 * 1024) return `${(value / 1024).toFixed(1)} KB`;
    if (value < 1024 * 1024 * 1024) return `${(value / (1024 * 1024)).toFixed(1)} MB`;
    return `${(value / (1024 * 1024 * 1024)).toFixed(2)} GB`;
  }

  fmtPlatform(value: string): string {
    if (!value) return 'generic';
    return value.charAt(0).toUpperCase() + value.slice(1);
  }

  private applySettings(data: AdminSettings): void {
    this.settings.set(data);
    this.settingsDraft.set({ ...data.values });
  }

  private fail(err: unknown): void {
    this.loading.set(false);
    this.error.set(this.messageFrom(err));
    this.toast.show(this.messageFrom(err));
  }

  private messageFrom(err: unknown): string {
    const anyErr = err as { status?: number; error?: { message?: string } };
    if (anyErr?.status === 0) return 'The API is unavailable. Check your connection.';
    return anyErr?.error?.message || 'Something went wrong. Please try again.';
  }
}

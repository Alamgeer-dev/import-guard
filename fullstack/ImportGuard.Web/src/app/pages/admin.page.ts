import { DatePipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ApiService } from '../core/api.service';
import { AuthService } from '../core/auth.service';
import { AdminOverview } from '../core/config';

@Component({
  selector: 'app-admin',
  imports: [RouterLink, DatePipe],
  template: `
    <section class="container pagehead">
      <div class="crumbs"><a routerLink="/">Home</a> / <a routerLink="/dashboard">Dashboard</a> / Admin</div>
      <div class="eyebrow">Private console</div>
      <h1>Admin overview.</h1>
      <p>
        Signed in as <strong>{{ user()?.email }}</strong>. This page is limited to the configured admin
        allowlist and is excluded from search engines.
      </p>
    </section>

    <section class="section" style="border-top:0;padding-top:24px">
      <div class="container">
        @if (loading()) {
          <div class="empty-state">Loading admin data…</div>
        } @else if (error()) {
          <div class="result-note error">
            <b style="color:var(--red)">Could not load admin data.</b> {{ error() }}
          </div>
          <div class="controls" style="margin-top:14px">
            <button class="btn primary" type="button" (click)="load()">Try again</button>
          </div>
        } @else if (overview(); as data) {
          <div class="admin-stats">
            <div class="admin-stat">
              <span class="eyebrow">Users</span>
              <b>{{ data.totals.users }}</b>
            </div>
            <div class="admin-stat">
              <span class="eyebrow">Jobs</span>
              <b>{{ data.totals.jobs }}</b>
            </div>
            <div class="admin-stat">
              <span class="eyebrow">Files</span>
              <b>{{ data.totals.files }}</b>
            </div>
            <div class="admin-stat">
              <span class="eyebrow">Rows processed</span>
              <b>{{ data.totals.rowsProcessed }}</b>
            </div>
            <div class="admin-stat">
              <span class="eyebrow">Errors found</span>
              <b class="bad">{{ data.totals.errors }}</b>
            </div>
            <div class="admin-stat">
              <span class="eyebrow">Warnings</span>
              <b class="warn">{{ data.totals.warnings }}</b>
            </div>
          </div>

          <div class="grid two" style="align-items:start">
            <div class="card admin-card">
              <div class="admin-card-head">
                <div>
                  <div class="eyebrow">Queue health</div>
                  <h2>Jobs by status</h2>
                </div>
                <button class="btn sm" type="button" (click)="load()" [disabled]="loading()">Refresh</button>
              </div>
              <div class="admin-bars">
                <div class="admin-bar"><span>Completed</span><i class="ok" style="width:100%"></i><b>{{ data.totals.completed }}</b></div>
                <div class="admin-bar"><span>Active</span><i class="warn" style="width:100%"></i><b>{{ data.totals.active }}</b></div>
                <div class="admin-bar"><span>Failed</span><i class="bad" style="width:100%"></i><b>{{ data.totals.failed }}</b></div>
              </div>
            </div>

            <div class="card admin-card">
              <div class="admin-card-head">
                <div>
                  <div class="eyebrow">Destinations</div>
                  <h2>Jobs by platform</h2>
                </div>
              </div>
              @if (data.platformCounts.length === 0) {
                <div class="empty-state">No jobs have been created yet.</div>
              } @else {
                <div class="admin-bars">
                  @for (item of data.platformCounts; track item.platform) {
                    <div class="admin-bar">
                      <span class="cap">{{ item.platform }}</span>
                      <i style="width:100%"></i>
                      <b>{{ item.count }}</b>
                    </div>
                  }
                </div>
              }
            </div>
          </div>

          <div class="card admin-card" style="margin-top:18px">
            <div class="admin-card-head">
              <div>
                <div class="eyebrow">Accounts</div>
                <h2>Recent users</h2>
              </div>
              <span class="muted">Latest 12</span>
            </div>
            @if (data.recentUsers.length === 0) {
              <div class="empty-state">No accounts yet.</div>
            } @else {
              <div class="tablewrap" style="max-height:none">
                <table>
                  <thead>
                    <tr><th>Email</th><th>Plan</th><th>Joined</th><th>Jobs</th></tr>
                  </thead>
                  <tbody>
                    @for (item of data.recentUsers; track item.id) {
                      <tr>
                        <td>{{ item.email }}</td>
                        <td><span class="tag">{{ item.plan }}</span></td>
                        <td class="mono">{{ item.createdAt | date:'mediumDate' }}</td>
                        <td class="mono">{{ item.jobs }}</td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            }
          </div>

          <div class="card admin-card" style="margin-top:18px">
            <div class="admin-card-head">
              <div>
                <div class="eyebrow">Activity</div>
                <h2>Recent jobs</h2>
              </div>
              <span class="muted">Latest 20</span>
            </div>
            @if (data.recentJobs.length === 0) {
              <div class="empty-state">No jobs yet.</div>
            } @else {
              <div class="tablewrap" style="max-height:520px">
                <table>
                  <thead>
                    <tr>
                      <th>Job</th><th>User</th><th>Platform</th><th>Status</th>
                      <th>Files</th><th>Rows</th><th>Errors</th><th>Warnings</th><th>Created</th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (job of data.recentJobs; track job.id) {
                      <tr>
                        <td class="mono">#{{ job.id }}</td>
                        <td>{{ job.userEmail || '—' }}</td>
                        <td><span class="tag">{{ job.platform }}</span></td>
                        <td><span class="badge" [class.ok]="job.status === 'Completed'" [class.warn]="job.status === 'Queued' || job.status === 'Running'" [class.error]="job.status === 'Failed'">{{ job.status }}</span></td>
                        <td class="mono">{{ job.files }}</td>
                        <td class="mono">{{ job.rowsProcessed }}</td>
                        <td class="mono">{{ job.errors }}</td>
                        <td class="mono">{{ job.warnings }}</td>
                        <td class="mono">{{ job.createdAt | date:'short' }}</td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            }
          </div>

          <p class="muted" style="margin-top:18px;font-size:12.5px">
            Admin data includes account emails and aggregate job statistics. Uploaded file contents are
            never shown here; temporary job files are deleted automatically after the retention window.
          </p>
        }
      </div>
    </section>
  `,
  styles: [`
    .admin-stats {
      display: grid;
      grid-template-columns: repeat(6, minmax(0, 1fr));
      gap: 12px;
      margin-bottom: 18px;
    }
    .admin-stat {
      padding: 16px 18px;
      border: 1px solid var(--line);
      border-radius: 14px;
      background: var(--surface);
      box-shadow: var(--shadow-sm);
    }
    .admin-stat b {
      display: block;
      margin-top: 6px;
      font-family: var(--font-display);
      font-size: clamp(22px, 2.4vw, 30px);
      letter-spacing: -1px;
      line-height: 1.1;
    }
    .admin-stat b.bad { color: var(--red); }
    .admin-stat b.warn { color: var(--amber); }
    .admin-card { padding: 22px; }
    .admin-card:hover { transform: none; box-shadow: var(--shadow-sm); }
    .admin-card-head {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 16px;
      margin-bottom: 16px;
    }
    .admin-card-head h2 { font-size: 20px; margin: 4px 0 0; letter-spacing: -.6px; }
    .admin-bars { display: grid; gap: 10px; }
    .admin-bar {
      display: grid;
      grid-template-columns: 120px minmax(0, 1fr) 48px;
      align-items: center;
      gap: 10px;
      font-size: 13px;
      color: var(--muted);
    }
    .admin-bar b { text-align: right; color: var(--text); font-family: var(--font-mono); font-size: 12.5px; }
    .admin-bar i {
      display: block;
      height: 8px;
      border-radius: 999px;
      background: var(--primary-soft);
      border: 1px solid #e0e7ff;
      opacity: .85;
    }
    .admin-bar i.ok { background: #ecfdf5; border-color: #a7f3d0; }
    .admin-bar i.warn { background: #fffbeb; border-color: #fde68a; }
    .admin-bar i.bad { background: #fef2f2; border-color: #fecaca; }
    .admin-bar .cap { text-transform: capitalize; color: var(--text-2); font-weight: 600; }
    @media (max-width: 1100px) {
      .admin-stats { grid-template-columns: repeat(3, minmax(0, 1fr)); }
    }
    @media (max-width: 560px) {
      .admin-stats { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      .admin-bar { grid-template-columns: 96px minmax(0, 1fr) 40px; }
    }
  `]
})
export class AdminPage {
  readonly overview = signal<AdminOverview | null>(null);
  readonly loading = signal(true);
  readonly error = signal('');
  readonly user = inject(AuthService).user;

  private readonly api = inject(ApiService);

  constructor() {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.error.set('');
    this.api.adminOverview().subscribe({
      next: data => {
        this.overview.set(data);
        this.loading.set(false);
      },
      error: err => {
        this.loading.set(false);
        this.error.set(err?.error?.message || 'The admin API did not respond. Please try again.');
      },
    });
  }
}

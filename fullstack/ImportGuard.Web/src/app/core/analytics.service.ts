import { isPlatformBrowser } from '@angular/common';
import { Injectable, PLATFORM_ID, inject } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { filter } from 'rxjs';
import { ApiService } from './api.service';

/**
 * Cookie-free first-party page analytics. The API derives country, device and
 * a daily visitor hash from the request, so the browser sends only the path
 * and the external referrer.
 */
@Injectable({ providedIn: 'root' })
export class AnalyticsService {
  private readonly router = inject(Router);
  private readonly api = inject(ApiService);
  private readonly platformId = inject(PLATFORM_ID);
  private started = false;
  private lastPath = '';

  init(): void {
    if (this.started || !isPlatformBrowser(this.platformId)) return;
    this.started = true;

    this.router.events
      .pipe(filter((event): event is NavigationEnd => event instanceof NavigationEnd))
      .subscribe(event => this.track(event.urlAfterRedirects));
  }

  private track(url: string): void {
    const path = (url.split(/[?#]/)[0] || '/').replace(/\/+$/, '') || '/';
    if (path === this.lastPath) return;

    const firstView = !this.lastPath;
    this.lastPath = path;

    if (path.startsWith('/admin')) return;

    const host = window.location.hostname;
    if (!host || host === 'localhost' || host === '127.0.0.1') return;

    const referrer = firstView ? document.referrer || '' : '';
    this.api.trackPageView(path, referrer).subscribe({ error: () => {} });
  }
}

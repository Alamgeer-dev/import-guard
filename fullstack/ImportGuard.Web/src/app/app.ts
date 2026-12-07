import { Component, inject, signal } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AnalyticsService } from './core/analytics.service';
import { ApiService } from './core/api.service';
import { AuthService } from './core/auth.service';
import { SiteConfig } from './core/config';
import { SeoService } from './core/seo.service';
import { ToastService } from './core/toast.service';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  templateUrl: './app.html',
  styleUrl: './app.css'
})
export class App {
  readonly auth = inject(AuthService);
  readonly toast = inject(ToastService);
  readonly menuOpen = signal(false);
  readonly site = signal<SiteConfig | null>(null);
  readonly bannerDismissed = signal(false);
  readonly year = new Date().getFullYear();

  private readonly api = inject(ApiService);

  toggleMenu(): void {
    this.menuOpen.update(open => !open);
  }

  closeMenu(): void {
    this.menuOpen.set(false);
  }

  private readonly router = inject(Router);

  constructor() {
    inject(SeoService).init();
    inject(AnalyticsService).init();
    this.api.siteConfig().subscribe({
      next: config => this.site.set(config),
      error: () => {},
    });
  }

  logout(): void {
    this.auth.logout();
    this.toast.show('Signed out.');
    this.router.navigateByUrl('/');
  }
}

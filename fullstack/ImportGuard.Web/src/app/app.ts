import { Component, inject, signal } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from './core/auth.service';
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
  readonly year = new Date().getFullYear();

  toggleMenu(): void {
    this.menuOpen.update(open => !open);
  }

  closeMenu(): void {
    this.menuOpen.set(false);
  }

  private readonly router = inject(Router);

  constructor() {
    inject(SeoService).init();
  }

  logout(): void {
    this.auth.logout();
    this.toast.show('Signed out.');
    this.router.navigateByUrl('/');
  }
}

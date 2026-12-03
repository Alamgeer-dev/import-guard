import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthService } from '../core/auth.service';
import { ToastService } from '../core/toast.service';

@Component({
  selector: 'app-auth',
  imports: [ReactiveFormsModule, RouterLink],
  template: `
    <section class="container auth-wrap">
      <div class="auth-card">
        <div class="eyebrow">{{ mode() === 'login' ? 'Welcome back' : 'Create an account' }}</div>
        <h1>{{ mode() === 'login' ? 'Sign in to ImportGuard' : 'Start validating in bulk' }}</h1>
        <p class="sub">{{ mode() === 'login' ? 'Access your bulk jobs and download history.' : 'Free plan: 5 files and 5 MB per bulk job. No card required.' }}</p>

        <form [formGroup]="form" (ngSubmit)="submit()" autocomplete="on">
          <div class="field">
            <label for="email">Work email</label>
            <input id="email" type="email" formControlName="email" placeholder="you@company.com" autocomplete="email" />
            @if (form.controls.email.touched && form.controls.email.invalid) {
              <small class="error-text">Enter a valid email address.</small>
            }
          </div>
          <div class="field">
            <label for="password">Password</label>
            <input id="password" type="password" formControlName="password" placeholder="At least 6 characters" [attr.autocomplete]="mode() === 'login' ? 'current-password' : 'new-password'" />
            @if (form.controls.password.touched && form.controls.password.invalid) {
              <small class="error-text">Password must be at least 6 characters.</small>
            }
          </div>

          @if (error()) {
            <div class="result-note" style="border-color:#ff708055;background:#ff70800d;margin:0 0 14px">
              <b style="color:var(--red)">Sign-in failed.</b> {{ error() }}
            </div>
          }

          <button class="btn primary" type="submit" style="width:100%" [disabled]="busy()">
            {{ busy() ? 'Please wait…' : (mode() === 'login' ? 'Sign in' : 'Create account') }}
          </button>
        </form>

        <p class="switch">
          @if (mode() === 'login') {
            New here? <a routerLink="/register">Create a free account</a>
          } @else {
            Already have an account? <a routerLink="/login">Sign in</a>
          }
        </p>
        <p class="hint">The API must be running at <code>http://localhost:5080</code>. Accounts are stored in the local SQLite database.</p>
      </div>
    </section>
  `,
  styles: [`
    .auth-wrap { padding:64px 0 20px; display:flex; justify-content:center; }
    .auth-card { width:100%; max-width:460px; border:1px solid var(--line); border-radius:22px; background:linear-gradient(155deg,#101a2c,#0b1424); padding:32px; box-shadow:0 24px 70px #0005; }
    .auth-card h1 { font-size:28px; letter-spacing:-1px; margin:10px 0 8px; }
    .auth-card form { margin-top:22px; }
    .error-text { color:var(--red); font-size:12px; display:block; margin-top:5px; }
    .switch { color:var(--muted); font-size:13.5px; margin:20px 0 0; }
    .switch a { color:var(--cyan); font-weight:700; }
    .hint code { color:var(--cyan); }
  `]
})
export class AuthPage {
  readonly mode = signal<'login' | 'register'>('login');
  readonly busy = signal(false);
  readonly error = signal('');

  private readonly fb = inject(FormBuilder);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly toast = inject(ToastService);

  readonly form = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(6)]]
  });

  constructor() {
    this.route.data.subscribe(data => {
      this.mode.set(data['mode'] === 'register' ? 'register' : 'login');
    });
    if (this.auth.token()) this.router.navigateByUrl('/dashboard');
  }

  submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const { email, password } = this.form.getRawValue();
    this.busy.set(true);
    this.error.set('');
    const request = this.mode() === 'login'
      ? this.auth.login(email, password)
      : this.auth.register(email, password);

    request.subscribe({
      next: user => {
        this.busy.set(false);
        this.toast.show(`Signed in as ${user.email} · ${user.plan} plan`);
        this.router.navigateByUrl('/dashboard');
      },
      error: err => {
        this.busy.set(false);
        this.error.set(this.apiError(err));
      }
    });
  }

  private apiError(err: unknown): string {
    const anyErr = err as { status?: number; error?: { message?: string; errors?: string[] } };
    if (anyErr?.status === 0) return 'The API is not running. Start the Hono API (npm start in backend) at http://localhost:5080.';
    if (anyErr?.error?.errors?.length) return anyErr.error.errors.join(' ');
    return anyErr?.error?.message || 'Check your details and try again.';
  }
}

import { Component, ElementRef, NgZone, afterNextRender, inject, signal, viewChild } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../core/auth.service';
import { GoogleCredentialResponse, loadGoogleIdentityScript } from '../core/google-identity';
import { ToastService } from '../core/toast.service';

@Component({
  selector: 'app-auth',
  imports: [ReactiveFormsModule, RouterLink],
  template: `
    <section class="auth-shell">
      <div class="container auth-grid">
        <aside class="auth-aside">
          <span class="pill dark"><span class="dot"></span> ImportGuard workspace</span>
          <h2>Clean data in.<br>Confident imports out.</h2>
          <p>Sign in to queue bulk validation jobs, keep a history of every upload, and download corrected CSV files plus diagnostics reports.</p>
          <ul class="auth-points">
            <li><b>✓</b> Bulk validate up to 5 files per job on Free</li>
            <li><b>✓</b> Per-file readiness scores and error details</li>
            <li><b>✓</b> Corrected CSV and report for every file</li>
            <li><b>✓</b> Temporary files expire automatically</li>
          </ul>
          <div class="auth-stats">
            <div><b>6</b><span>profiles</span></div>
            <div><b>24h</b><span>retention</span></div>
            <div><b>100%</b><span>same-origin API</span></div>
          </div>
        </aside>

        <div class="auth-card">
          <div class="eyebrow">{{ mode() === 'login' ? 'Welcome back' : 'Create an account' }}</div>
          <h1>{{ mode() === 'login' ? 'Sign in to ImportGuard' : 'Start validating in bulk' }}</h1>
          <p class="sub">{{ mode() === 'login' ? 'Access your bulk jobs and download history.' : 'Free plan: 5 files and 5 MB per bulk job. No card required.' }}</p>

          <div class="google-block" [class.hidden]="!googleEnabled()">
            <div #googleButton class="google-button" aria-label="Continue with Google"></div>
            <div class="auth-divider"><span>{{ mode() === 'login' ? 'or sign in with email' : 'or sign up with email' }}</span></div>
          </div>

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
              <div class="result-note error" style="margin:0 0 14px">
                <b>Sign-in failed.</b> {{ error() }}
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
          <p class="hint">Single-file tools and bulk jobs run on the same ImportGuard API.</p>
        </div>
      </div>
    </section>
  `,
  styles: [`
    .auth-shell { position:relative; overflow:hidden; padding:64px 0 72px; background:
      radial-gradient(800px 420px at 90% 0%, rgba(124,58,237,.12), transparent 60%),
      radial-gradient(700px 360px at 4% 10%, rgba(8,145,178,.12), transparent 58%),
      linear-gradient(180deg,#f4f6ff 0%, var(--bg) 100%); border-bottom:1px solid var(--line); }
    .auth-grid { display:grid; grid-template-columns:1.1fr .9fr; gap:48px; max-width:1240px; margin:0 auto; align-items:stretch; }
    .auth-aside { position:relative; overflow:hidden; border-radius:28px; padding:44px; color:#dbeafe; background:linear-gradient(150deg,#111a3d 0%,#1e1b4b 52%,#0e7490 130%); box-shadow:var(--shadow-lg); display:flex; flex-direction:column; justify-content:center; }
    .auth-aside:before { content:""; position:absolute; width:360px; height:360px; right:-110px; top:-120px; border-radius:50%; background:radial-gradient(circle,rgba(94,234,212,.38),transparent 66%); }
    .auth-aside:after { content:""; position:absolute; width:320px; height:320px; left:-120px; bottom:-140px; border-radius:50%; background:radial-gradient(circle,rgba(129,140,248,.4),transparent 66%); }
    .auth-aside > * { position:relative; z-index:1; }
    .auth-aside h2 { color:#fff; font-size:clamp(28px,3vw,40px); line-height:1.08; letter-spacing:-1.5px; margin:18px 0 14px; }
    .auth-aside p { color:#c7d2fe; font-size:14.5px; margin:0; max-width:430px; }
    .auth-points { list-style:none; padding:0; margin:28px 0 0; display:grid; gap:11px; }
    .auth-points li { display:flex; gap:10px; align-items:flex-start; color:#dbeafe; font-size:13.5px; }
    .auth-points b { color:#5eead4; line-height:1.5; }
    .auth-stats { display:grid; grid-template-columns:repeat(3,1fr); gap:10px; margin-top:32px; border-top:1px solid rgba(255,255,255,.15); padding-top:22px; }
    .auth-stats b { display:block; font-family:var(--font-display); font-size:24px; line-height:1.2; color:#fff; letter-spacing:-.8px; }
    .auth-stats span { font-size:10.5px; text-transform:uppercase; letter-spacing:.9px; color:#a5b4fc; font-weight:700; }
    .auth-card { width:100%; max-width:490px; justify-self:end; border:1px solid var(--line); border-radius:26px; background:var(--surface); padding:38px; box-shadow:var(--shadow-md); display:flex; flex-direction:column; justify-content:center; }
    .auth-card h1 { font-size:29px; letter-spacing:-1.1px; margin:10px 0 8px; line-height:1.15; }
    .auth-card form { margin-top:22px; }
    .google-block { margin-top:22px; }
    .google-button { display:flex; justify-content:center; min-height:44px; }
    .google-button > div { width:100% !important; }
    .google-button iframe { margin:0 auto; }
    .auth-divider { display:flex; align-items:center; gap:12px; margin:18px 0 0; color:var(--dim); font-size:12px; font-weight:600; }
    .auth-divider:before,.auth-divider:after { content:""; flex:1; height:1px; background:var(--line); }
    .error-text { color:var(--red); font-size:12px; display:block; margin-top:5px; }
    .switch { color:var(--muted); font-size:13.5px; margin:20px 0 0; }
    .switch a { color:var(--primary); font-weight:700; }
    .hint code { color:var(--cyan); }
    @media (max-width:980px) {
      .auth-grid { grid-template-columns:1fr; max-width:620px; gap:24px; }
      .auth-aside { order:2; padding:32px; }
      .auth-card { order:1; justify-self:stretch; max-width:none; padding:30px; }
      .auth-aside h2 { font-size:28px; }
    }
    @media (max-width:540px) {
      .auth-shell { padding:36px 0 44px; }
      .auth-aside { display:none; }
      .auth-card { padding:24px; }
    }
  `]
})
export class AuthPage {
  readonly mode = signal<'login' | 'register'>('login');
  readonly busy = signal(false);
  readonly error = signal('');
  readonly googleEnabled = signal(false);

  private readonly fb = inject(FormBuilder);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly toast = inject(ToastService);
  private readonly zone = inject(NgZone);
  private readonly googleButton = viewChild<ElementRef<HTMLDivElement>>('googleButton');

  readonly form = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(6)]]
  });

  constructor() {
    this.route.data.subscribe(data => {
      this.mode.set(data['mode'] === 'register' ? 'register' : 'login');
    });
    if (this.auth.token()) this.router.navigateByUrl('/dashboard');

    afterNextRender(() => { void this.setupGoogle(); });
  }

  /**
   * Render Google's button only when the Worker has a GOOGLE_CLIENT_ID.
   * Without one the email/password form remains the only sign-in method.
   */
  private async setupGoogle(): Promise<void> {
    try {
      const config = await firstValueFrom(this.auth.googleConfig());
      if (!config.enabled || !config.clientId) return;

      await loadGoogleIdentityScript();
      const api = window.google?.accounts?.id;
      const container = this.googleButton()?.nativeElement;
      if (!api || !container) return;

      api.initialize({
        client_id: config.clientId,
        callback: response => this.zone.run(() => this.handleGoogleCredential(response)),
        ux_mode: 'popup',
      });

      this.googleEnabled.set(true);
      requestAnimationFrame(() => {
        const el = this.googleButton()?.nativeElement;
        if (!el) return;
        api.renderButton(el, {
          type: 'standard',
          theme: 'outline',
          size: 'large',
          text: 'continue_with',
          shape: 'pill',
          logo_alignment: 'left',
          width: Math.max(200, Math.min(400, Math.floor(el.clientWidth || 320))),
        });
      });
    } catch {
      // Keep the email/password path working if Google is unavailable.
      this.googleEnabled.set(false);
    }
  }

  private handleGoogleCredential(response: GoogleCredentialResponse): void {
    if (!response?.credential) {
      this.error.set('Google sign-in was cancelled.');
      return;
    }

    this.busy.set(true);
    this.error.set('');
    this.auth.loginWithGoogle(response.credential).subscribe({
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
    if (anyErr?.status === 0) return 'The ImportGuard API is unavailable. Check your connection and try again.';
    if (anyErr?.error?.errors?.length) return anyErr.error.errors.join(' ');
    return anyErr?.error?.message || 'Check your details and try again.';
  }
}

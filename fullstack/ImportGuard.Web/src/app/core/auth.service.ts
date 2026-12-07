import { Injectable, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, map, tap } from 'rxjs';
import { API_BASE, AuthUser, GoogleAuthConfig } from './config';

const STORAGE_KEY = 'importguard.auth';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  readonly user = signal<AuthUser | null>(this.restore());
  readonly token = () => this.user()?.token ?? null;

  private restore(): AuthUser | null {
    if (typeof localStorage === 'undefined') return null;
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? (JSON.parse(raw) as AuthUser) : null;
    } catch {
      return null;
    }
  }

  register(email: string, password: string): Observable<AuthUser> {
    return this.http.post<AuthUser>(`${API_BASE}/api/auth/register`, { email, password })
      .pipe(tap(user => this.store(user)));
  }

  login(email: string, password: string): Observable<AuthUser> {
    return this.http.post<AuthUser>(`${API_BASE}/api/auth/login`, { email, password })
      .pipe(tap(user => this.store(user)));
  }

  googleConfig(): Observable<GoogleAuthConfig> {
    return this.http.get<GoogleAuthConfig>(`${API_BASE}/api/auth/google/config`);
  }

  /** Refresh the signed-in account from the API (keeps the current token). */
  me(): Observable<AuthUser> {
    return this.http.get<Omit<AuthUser, 'token'>>(`${API_BASE}/api/auth/me`).pipe(
      map(account => ({ ...account, token: this.token() ?? '' })),
      tap(user => this.store(user)),
    );
  }

  loginWithGoogle(credential: string): Observable<AuthUser> {
    return this.http.post<AuthUser>(`${API_BASE}/api/auth/google`, { credential })
      .pipe(tap(user => this.store(user)));
  }

  logout(): void {
    this.user.set(null);
    if (typeof localStorage !== 'undefined') localStorage.removeItem(STORAGE_KEY);
  }

  private store(user: AuthUser): void {
    this.user.set(user);
    if (typeof localStorage !== 'undefined') localStorage.setItem(STORAGE_KEY, JSON.stringify(user));
  }
}

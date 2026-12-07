import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { catchError, map, of } from 'rxjs';
import { AuthService } from './auth.service';

/**
 * Admin routes are guarded twice: this check only decides what the UI shows.
 * The API independently enforces the ADMIN_EMAILS allowlist on every request.
 */
export const adminGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  const router = inject(Router);

  if (!auth.token()) return router.createUrlTree(['/login']);

  return auth.me().pipe(
    map(user => (user.isAdmin ? true : router.createUrlTree(['/dashboard']))),
    catchError(() => of(router.createUrlTree(['/login']))),
  );
};

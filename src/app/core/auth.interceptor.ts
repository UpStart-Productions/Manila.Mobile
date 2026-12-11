import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { from, switchMap, catchError, throwError } from 'rxjs';
import { environment } from '../../environments/environment';
import { AuthService } from './auth.service';
import { ImpersonationService } from './impersonation.service';
import { TenantService } from './tenant.service';

/** Attaches the Cognito id token as a Bearer header on API requests. On a 401 it refreshes the
 * token and retries once. It only sends the person to /login when Cognito itself rejects the
 * refresh token; the only other way out is tapping Log out. */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const authService = inject(AuthService);
  const tenant = inject(TenantService);
  const impersonation = inject(ImpersonationService);
  const router = inject(Router);

  const isApiRequest = req.url.startsWith(environment.apiBaseUrl);
  if (!isApiRequest) {
    return next(req);
  }

  const withAuth = (token: string | null) => {
    const headers: Record<string, string> = {};
    if (token) headers['Authorization'] = `Bearer ${token}`;
    const impersonateId = impersonation.headerUserId();
    if (impersonateId) headers['x-impersonate-user-id'] = impersonateId;
    else {
      const slug = tenant.headerSlug();
      if (slug) headers['x-tenant-slug'] = slug;
    }
    return Object.keys(headers).length ? req.clone({ setHeaders: headers }) : req;
  };

  return from(authService.getIdToken()).pipe(
    switchMap((token) => next(withAuth(token))),
    catchError((err: unknown) => {
      if (!(err instanceof HttpErrorResponse) || err.status !== 401) {
        return throwError(() => err);
      }
      return from(authService.recoverFromUnauthorized()).pipe(
        switchMap((outcome) => {
          if (outcome === 'refreshed') {
            // A 401 after a fresh token is the endpoint saying no (e.g. an integration not connected),
            // not a dead login: pass the error on, stay signed in.
            return from(authService.getIdToken()).pipe(switchMap((token) => next(withAuth(token))));
          }
          if (outcome === 'rejected') {
            authService.handleUnauthorized();
            router.navigate(['/login']);
          }
          return throwError(() => err);
        }),
      );
    }),
  );
};

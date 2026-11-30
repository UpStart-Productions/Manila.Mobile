import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { from, switchMap, catchError, throwError } from 'rxjs';
import { environment } from '../../environments/environment';
import { AuthService } from './auth.service';
import { TenantService } from './tenant.service';

/** Attaches the Cognito id token as a Bearer header on API requests, and
 * bounces to /login on a 401 (expired/invalid session). */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const authService = inject(AuthService);
  const tenant = inject(TenantService);
  const router = inject(Router);

  const isApiRequest = req.url.startsWith(environment.apiBaseUrl);
  if (!isApiRequest) {
    return next(req);
  }

  return from(authService.getIdToken()).pipe(
    switchMap((token) => {
      const headers: Record<string, string> = {};
      if (token) headers['Authorization'] = `Bearer ${token}`;
      const slug = tenant.headerSlug();
      if (slug) headers['x-tenant-slug'] = slug;
      const authedReq = Object.keys(headers).length ? req.clone({ setHeaders: headers }) : req;
      return next(authedReq);
    }),
    catchError((err: unknown) => {
      if (err instanceof HttpErrorResponse && err.status === 401) {
        authService.handleUnauthorized();
        router.navigate(['/login']);
      }
      return throwError(() => err);
    }),
  );
};

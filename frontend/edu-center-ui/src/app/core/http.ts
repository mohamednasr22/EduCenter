import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';
import { AuthService } from './auth.service';
import { ToastService } from './ui.service';

/** Attaches the JWT and turns API errors into readable toasts. */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(AuthService);
  const toast = inject(ToastService);
  const token = auth.token;
  const request = token ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } }) : req;

  return next(request).pipe(
    catchError((err: HttpErrorResponse) => {
      if (err.status === 401 && !req.url.endsWith('/auth/login')) {
        toast.error('انتهت الجلسة، سجّل الدخول مرة أخرى');
        auth.logout();
      } else if (err.status === 403 && !req.url.endsWith('/auth/login')) {
        toast.error('ليس لديك صلاحية لتنفيذ هذا الإجراء');
      } else {
        toast.error(errorMessage(err));
      }
      return throwError(() => err);
    })
  );
};

export function errorMessage(err: HttpErrorResponse): string {
  if (err.status === 0) return 'تعذر الاتصال بالخادم، تأكد من تشغيل الـ API';
  const body = err.error;
  if (body?.errors) {
    const first = Object.values(body.errors as Record<string, string[]>)[0];
    if (first?.length) return first[0];
  }
  return body?.detail || body?.title || 'حدث خطأ غير متوقع';
}

export const authGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  if (auth.isLoggedIn() && auth.token) return true;
  auth.logout(false);
  return inject(Router).createUrlTree(['/login']);
};

export const adminGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  return auth.isAdmin() ? true : inject(Router).createUrlTree(['/dashboard']);
};

export const guestGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  return auth.isLoggedIn() && auth.token ? inject(Router).createUrlTree(['/dashboard']) : true;
};

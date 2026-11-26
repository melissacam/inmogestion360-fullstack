import type { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, throwError } from 'rxjs';
import { API_BASE } from '../api/crud-api';
import { ApiError } from '../models';
import { AuthService, URL_LOGIN } from './auth.service';

/**
 * Añade `Authorization: Bearer <jwt>` a las peticiones a la API y, si la API responde 401
 * (token caducado, inválido o usuario desactivado), cierra la sesión y redirige a /login
 * conservando la URL actual en `returnUrl`. El 401 del propio login lo gestiona su formulario.
 *
 * Se registra ANTES que `errorInterceptor`: éste (más interno) normaliza el error a `ApiError`.
 */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(AuthService);
  const esApi = req.url.startsWith(API_BASE);
  const token = auth.token();
  const peticion = esApi && token ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } }) : req;

  return next(peticion).pipe(
    catchError((e: unknown) => {
      if (esApi && req.url !== URL_LOGIN && e instanceof ApiError && e.status === 401) auth.expirar();
      return throwError(() => e);
    }),
  );
};

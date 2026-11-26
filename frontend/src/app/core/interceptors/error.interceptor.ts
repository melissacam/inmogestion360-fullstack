import { HttpErrorResponse, type HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, throwError } from 'rxjs';
import { ApiError } from '../models';
import { ToastService } from '../services/toast.service';
import { SIN_TOAST } from './http-context';

/**
 * Cuerpo de error del backend NestJS: `{ statusCode, error, code, message, details?, path, timestamp }`.
 * (Se acepta también el formato anidado `{ error: { code, message, details } }` de la Fase 1.)
 */
interface CuerpoError {
  code?: string;
  message?: string | string[];
  details?: unknown;
  error?: string | { code?: string; message?: string; details?: unknown };
}

const TITULOS: Record<number, string> = {
  400: 'Datos no válidos',
  403: 'Acceso restringido',
  429: 'Demasiados intentos',
  404: 'No encontrado',
  409: 'Operación no permitida',
};

/** Convierte cualquier HttpErrorResponse en un ApiError coherente. */
export function normalizarError(err: HttpErrorResponse): ApiError {
  const cuerpo = (typeof err.error === 'object' ? err.error : null) as CuerpoError | null;
  const anidado = typeof cuerpo?.error === 'object' ? cuerpo.error : null;
  if (anidado?.code) return new ApiError(err.status, anidado.code, anidado.message ?? 'Error inesperado', anidado.details);
  if (cuerpo?.code) {
    const mensaje = Array.isArray(cuerpo.message) ? cuerpo.message.join('; ') : cuerpo.message;
    return new ApiError(err.status, cuerpo.code, mensaje ?? 'Error inesperado', cuerpo.details);
  }

  // Sin cuerpo JSON del backend: red caída, proxy sin destino (5xx del dev-server) o timeout.
  if (err.status === 0 || err.status >= 500) {
    return new ApiError(0, 'NETWORK', 'No se pudo conectar con el servidor. Revisa que la API esté en marcha.');
  }
  return new ApiError(err.status, 'HTTP_' + err.status, err.message);
}

/**
 * Manejo global de errores HTTP: normaliza el error y lo muestra en un toast
 * (con el motivo real del backend, p. ej. el 409 de integridad). Re-lanza el
 * ApiError para que el store/formulario pueda reaccionar (errores por campo, etc.).
 */
export const errorInterceptor: HttpInterceptorFn = (req, next) => {
  const toast = inject(ToastService);
  return next(req).pipe(
    catchError((e: unknown) => {
      if (!(e instanceof HttpErrorResponse)) return throwError(() => e);
      const error = normalizarError(e);
      if (!req.context.get(SIN_TOAST) && error.status !== 401) {
        const detalle = error.status === 400 ? resumenCampos(error) : '';
        toast.error(error.message + detalle, TITULOS[error.status] ?? (error.sinConexion ? 'Sin conexión' : 'Error'));
      }
      return throwError(() => error);
    }),
  );
};

function resumenCampos(error: ApiError): string {
  const campos = Object.values(error.erroresPorCampo);
  if (!campos.length) return '';
  const primeros = campos.slice(0, 2).join(' · ');
  return `: ${primeros}${campos.length > 2 ? ` (+${campos.length - 2})` : ''}`;
}

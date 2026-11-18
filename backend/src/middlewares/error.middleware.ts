import type { ErrorRequestHandler, RequestHandler } from 'express';
import mongoose from 'mongoose';
import { ZodError } from 'zod';
import { HttpError } from '../utils/http-error.js';

const NOMBRES_CAMPO: Record<string, string> = {
  referencia: 'referencia',
  cedula: 'cédula',
  codigo: 'código de oficina',
};

/** 404 para rutas inexistentes de la API. */
export const notFoundHandler: RequestHandler = (req, _res, next) => {
  next(new HttpError(404, 'ROUTE_NOT_FOUND', `Ruta no encontrada: ${req.method} ${req.originalUrl}`));
};

interface MongoDuplicateError {
  code: number;
  keyValue?: Record<string, unknown>;
  keyPattern?: Record<string, unknown>;
}
const esDuplicado = (err: unknown): err is MongoDuplicateError =>
  typeof err === 'object' && err !== null && (err as { code?: unknown }).code === 11000;

/** Traduce cualquier error a `{ error: { code, message, details? } }` con el estado HTTP correcto. */
export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  let httpError: HttpError;

  if (err instanceof HttpError) {
    httpError = err;
  } else if (err instanceof ZodError) {
    httpError = new HttpError(
      400,
      'VALIDATION_ERROR',
      'Los datos enviados no son válidos',
      err.issues.map((i) => ({ campo: i.path.join('.'), mensaje: i.message })),
    );
  } else if (err instanceof mongoose.Error.ValidationError) {
    httpError = new HttpError(
      400,
      'VALIDATION_ERROR',
      'Los datos enviados no son válidos',
      Object.values(err.errors).map((e) => ({ campo: e.path, mensaje: e.message })),
    );
  } else if (err instanceof mongoose.Error.CastError) {
    httpError = new HttpError(400, 'INVALID_ID', `Valor inválido para "${err.path}"`, { campo: err.path, valor: err.value });
  } else if (esDuplicado(err)) {
    const campos = Object.keys(err.keyPattern ?? err.keyValue ?? {});
    // El índice parcial de visitas también produce E11000: es un conflicto de agenda.
    if (campos.includes('hora') && campos.includes('inmuebleId')) {
      httpError = new HttpError(409, 'SCHEDULE_CONFLICT', 'Ya existe una visita activa para ese inmueble en la misma fecha y hora', err.keyValue);
    } else {
      const campo = campos[0] ?? 'campo';
      httpError = new HttpError(
        409,
        'DUPLICATE',
        `Ya existe un registro con ese valor de ${NOMBRES_CAMPO[campo] ?? campo}`,
        { campo, valor: err.keyValue?.[campo] },
      );
    }
  } else if (err instanceof SyntaxError && 'body' in err) {
    httpError = new HttpError(400, 'INVALID_JSON', 'El cuerpo de la petición no es un JSON válido');
  } else {
    console.error('[error] no controlado:', err);
    httpError = new HttpError(500, 'INTERNAL', 'Error interno del servidor');
  }

  if (httpError.status >= 500 && err instanceof HttpError) console.error('[error]', err);

  res.status(httpError.status).json({
    error: {
      code: httpError.code,
      message: httpError.message,
      ...(httpError.details !== undefined ? { details: httpError.details } : {}),
    },
  });
};

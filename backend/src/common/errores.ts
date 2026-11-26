import { BadRequestException, ConflictException, ForbiddenException, HttpException, NotFoundException } from '@nestjs/common';

/**
 * Códigos de error estables que el frontend interpreta (se conservan los de la Fase 1).
 * Viajan en el campo `code` del cuerpo de error, junto a `statusCode`, `error`, `message`, `details`, `path` y `timestamp`.
 */
export type CodigoError =
  | 'VALIDATION_ERROR'
  | 'INVALID_ID'
  | 'INVALID_JSON'
  | 'REFERENCE_NOT_FOUND'
  | 'UNAUTHORIZED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'ROUTE_NOT_FOUND'
  | 'DUPLICATE'
  | 'CONFLICT'
  | 'INTEGRITY'
  | 'SCHEDULE_CONFLICT'
  | 'INVALID_STATE'
  | 'PAYLOAD_TOO_LARGE'
  | 'TOO_MANY_REQUESTS'
  | 'INTERNAL';

/** Cuerpo que llevan dentro las excepciones HTTP de la aplicación. */
export interface CuerpoExcepcion {
  code: CodigoError;
  message: string;
  details?: unknown;
}

export interface DetalleCampo {
  campo: string;
  mensaje: string;
}

const cuerpo = (code: CodigoError, message: string, details?: unknown): CuerpoExcepcion =>
  details === undefined ? { code, message } : { code, message, details };

/** 400 Bad Request (validación, referencia inexistente, id inválido…). */
export const solicitudInvalida = (message: string, details?: unknown, code: CodigoError = 'VALIDATION_ERROR') =>
  new BadRequestException(cuerpo(code, message, details));

/** 404 Not Found. */
export const noEncontrado = (message: string, details?: unknown) => new NotFoundException(cuerpo('NOT_FOUND', message, details));

/** 409 Conflict (duplicado, integridad, agenda, estado). */
export const conflicto = (message: string, details?: unknown, code: CodigoError = 'CONFLICT') =>
  new ConflictException(cuerpo(code, message, details));

/** 403 Forbidden. */
export const prohibido = (message: string, details?: unknown) => new ForbiddenException(cuerpo('FORBIDDEN', message, details));

/** Excepción con estado decidido en tiempo de ejecución (p. ej. el problema más relevante de una lista). */
export const errorHttp = (status: number, code: CodigoError, message: string, details?: unknown) =>
  new HttpException(cuerpo(code, message, details), status);

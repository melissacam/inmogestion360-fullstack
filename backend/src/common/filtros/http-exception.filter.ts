import { ArgumentsHost, Catch, HttpException, HttpStatus, Logger, type ExceptionFilter } from '@nestjs/common';
import type { Request, Response } from 'express';
import mongoose from 'mongoose';
import { STATUS_CODES } from 'node:http';
import type { CodigoError, CuerpoExcepcion } from '../errores.js';

/** Cuerpo de error común de la API. */
export interface CuerpoError {
  statusCode: number;
  error: string;
  code: CodigoError;
  message: string;
  details?: unknown;
  path: string;
  timestamp: string;
}

const CODIGO_POR_ESTADO: Record<number, CodigoError> = {
  400: 'VALIDATION_ERROR',
  401: 'UNAUTHORIZED',
  403: 'FORBIDDEN',
  404: 'NOT_FOUND',
  409: 'CONFLICT',
  413: 'PAYLOAD_TOO_LARGE',
  429: 'TOO_MANY_REQUESTS',
};

const MENSAJE_POR_ESTADO: Record<number, string> = {
  401: 'No autenticado: inicie sesión para continuar',
  403: 'No tiene permiso para realizar esta acción',
  413: 'El contenido enviado es demasiado grande',
  429: 'Demasiadas solicitudes: espere un momento e inténtelo de nuevo',
};

const NOMBRES_CAMPO: Record<string, string> = {
  referencia: 'referencia',
  cedula: 'cédula',
  codigo: 'código',
  email: 'correo electrónico',
  identificacion: 'identificación',
};

interface ErrorDuplicado {
  code: number;
  keyValue?: Record<string, unknown>;
  keyPattern?: Record<string, unknown>;
}
const esDuplicado = (e: unknown): e is ErrorDuplicado =>
  typeof e === 'object' && e !== null && (e as { code?: unknown }).code === 11000;

/**
 * Filtro global: toda respuesta de error tiene la forma
 * `{ statusCode, error, code, message, details?, path, timestamp }`.
 * Traduce también los errores de Mongoose (validación, cast, clave duplicada E11000).
 */
@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const res = ctx.getResponse<Response>();
    const req = ctx.getRequest<Request>();
    const { status, code, message, details } = this.traducir(exception);

    const cuerpo: CuerpoError = {
      statusCode: status,
      error: STATUS_CODES[status] ?? 'Error',
      code,
      message,
      ...(details !== undefined ? { details } : {}),
      path: req.originalUrl ?? req.url,
      timestamp: new Date().toISOString(),
    };
    res.status(status).json(cuerpo);
  }

  private traducir(exception: unknown): { status: number; code: CodigoError; message: string; details?: unknown } {
    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const r = exception.getResponse();
      if (typeof r === 'object' && r !== null && 'code' in r && typeof (r as CuerpoExcepcion).code === 'string') {
        const c = r as CuerpoExcepcion;
        return { status, code: c.code, message: c.message, details: c.details };
      }
      // Excepciones de Nest / Express / Passport / Throttler sin nuestro formato.
      const mensajeOriginal = typeof r === 'string' ? r : [(r as { message?: string | string[] }).message ?? exception.message].flat().join('; ');
      if (status === 404 && /^Cannot (GET|POST|PUT|PATCH|DELETE)/.test(mensajeOriginal)) {
        return { status, code: 'ROUTE_NOT_FOUND', message: `Ruta no encontrada: ${mensajeOriginal.replace(/^Cannot /, '')}` };
      }
      if (status === 400 && (exception.cause instanceof SyntaxError || /JSON/i.test(mensajeOriginal))) {
        return { status, code: 'INVALID_JSON', message: 'El cuerpo de la petición no es un JSON válido' };
      }
      return {
        status,
        code: CODIGO_POR_ESTADO[status] ?? (status >= 500 ? 'INTERNAL' : 'VALIDATION_ERROR'),
        message: MENSAJE_POR_ESTADO[status] ?? mensajeOriginal,
      };
    }

    if (exception instanceof mongoose.Error.ValidationError) {
      return {
        status: HttpStatus.BAD_REQUEST,
        code: 'VALIDATION_ERROR',
        message: 'Los datos enviados no son válidos',
        details: Object.values(exception.errors).map((e) => ({ campo: e.path, mensaje: e.message })),
      };
    }
    if (exception instanceof mongoose.Error.CastError) {
      return {
        status: HttpStatus.BAD_REQUEST,
        code: 'INVALID_ID',
        message: `Valor inválido para "${exception.path}"`,
        details: { campo: exception.path, valor: exception.value },
      };
    }
    if (esDuplicado(exception)) return this.duplicado(exception);

    this.logger.error(exception instanceof Error ? (exception.stack ?? exception.message) : String(exception));
    return { status: HttpStatus.INTERNAL_SERVER_ERROR, code: 'INTERNAL', message: 'Error interno del servidor' };
  }

  /** E11000: los índices únicos son la segunda barrera ante condiciones de carrera. */
  private duplicado(err: ErrorDuplicado) {
    const campos = Object.keys(err.keyPattern ?? err.keyValue ?? {});
    if (campos.includes('hora') && campos.includes('inmuebleId')) {
      return {
        status: HttpStatus.CONFLICT,
        code: 'SCHEDULE_CONFLICT' as const,
        message: 'Ya existe una visita activa para ese inmueble en la misma fecha y hora',
        details: err.keyValue,
      };
    }
    if (campos.includes('contratoId') && campos.includes('periodo')) {
      return {
        status: HttpStatus.CONFLICT,
        code: 'DUPLICATE' as const,
        message: 'Ya existe una obligación de pago para ese contrato y período',
        details: err.keyValue,
      };
    }
    const campo = campos[0] ?? 'campo';
    return {
      status: HttpStatus.CONFLICT,
      code: 'DUPLICATE' as const,
      message: `Ya existe un registro con ese valor de ${NOMBRES_CAMPO[campo] ?? campo}`,
      details: { campo, valor: err.keyValue?.[campo] },
    };
  }
}

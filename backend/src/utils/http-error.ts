export type ErrorCode =
  | 'VALIDATION_ERROR'
  | 'INVALID_ID'
  | 'INVALID_JSON'
  | 'NOT_FOUND'
  | 'ROUTE_NOT_FOUND'
  | 'DUPLICATE'
  | 'CONFLICT'
  | 'REFERENCE_NOT_FOUND'
  | 'INTEGRITY'
  | 'SCHEDULE_CONFLICT'
  | 'INVALID_STATE'
  | 'INTERNAL';

/** Error de aplicación con estado HTTP y código estable que el frontend puede interpretar. */
export class HttpError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: ErrorCode,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = 'HttpError';
  }

  static badRequest(message: string, details?: unknown, code: ErrorCode = 'VALIDATION_ERROR'): HttpError {
    return new HttpError(400, code, message, details);
  }

  static notFound(message: string, details?: unknown): HttpError {
    return new HttpError(404, 'NOT_FOUND', message, details);
  }

  static conflict(message: string, details?: unknown, code: ErrorCode = 'CONFLICT'): HttpError {
    return new HttpError(409, code, message, details);
  }
}

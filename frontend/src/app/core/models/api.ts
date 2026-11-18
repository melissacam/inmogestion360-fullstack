/** Contrato de respuesta del backend. */
export interface ApiRespuesta<T> {
  data: T;
  meta?: Record<string, unknown> & { total?: number };
}

export interface DetalleError {
  campo: string;
  mensaje: string;
}

/** Error normalizado por el interceptor: lo reciben stores y formularios. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details?: unknown,
  ) {
    super(message);
    this.name = 'ApiError';
  }

  /** Errores por campo (400 de validación) → para pintarlos bajo cada input. */
  get erroresPorCampo(): Record<string, string> {
    if (!Array.isArray(this.details)) return {};
    return Object.fromEntries(
      (this.details as Partial<DetalleError>[])
        .filter((d): d is DetalleError => typeof d?.campo === 'string' && typeof d?.mensaje === 'string')
        .map((d) => [d.campo, d.mensaje]),
    );
  }

  get sinConexion(): boolean {
    return this.status === 0 || this.status === 502 || this.status === 503 || this.status === 504;
  }
}

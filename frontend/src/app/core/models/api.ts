/** Metadatos de paginación que devuelve el servidor en los listados. */
export interface MetaPagina {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

/** Contrato de respuesta del backend: `{ data }` o, en listados, `{ data, meta }`. */
export interface ApiRespuesta<T> {
  data: T;
  meta?: MetaPagina;
}

/** Una página de un listado paginado por el servidor. */
export interface Pagina<T> {
  data: T[];
  meta: MetaPagina;
}

/** Parámetros comunes de los listados del servidor: `?page=1&limit=10&sort=campo:asc&q=…`. */
export interface ConsultaPagina {
  page?: number;
  limit?: number;
  sort?: string;
  q?: string;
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

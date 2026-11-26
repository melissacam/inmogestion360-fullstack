import { HttpClient, HttpContext, HttpParams } from '@angular/common/http';
import { inject } from '@angular/core';
import { forkJoin, map, of, switchMap, type Observable } from 'rxjs';
import type { ApiRespuesta, ConsultaPagina, Entidad, Pagina } from '../models';

/** API NestJS de la Fase 2 (versionada). El proxy de desarrollo reenvía /api → :3000. */
export const API_BASE = '/api/v1';

/** Máximo de elementos por página que acepta el servidor. */
export const LIMITE_MAXIMO = 100;

/** Convierte un objeto de filtros en HttpParams (ignora vacíos; arrays → "a,b"). */
export function aParams(filtros: object = {}): HttpParams {
  let params = new HttpParams();
  for (const [clave, valor] of Object.entries(filtros)) {
    if (valor === undefined || valor === null || valor === '' || (Array.isArray(valor) && !valor.length)) continue;
    params = params.set(clave, Array.isArray(valor) ? valor.join(',') : String(valor));
  }
  return params;
}

/**
 * Servicio HTTP puro y genérico para un recurso REST `{ data, meta }`.
 * Sólo transporta datos: no guarda estado ni aplica reglas (eso es de los stores).
 */
export abstract class CrudApi<T extends Entidad, TDatos> {
  protected readonly http = inject(HttpClient);
  protected abstract readonly recurso: string;

  protected get url(): string {
    return `${API_BASE}/${this.recurso}`;
  }

  /** Una página del listado, paginada, filtrada y ordenada en el servidor. */
  listarPagina(consulta: ConsultaPagina & object = {}, context?: HttpContext): Observable<Pagina<T>> {
    return this.http
      .get<ApiRespuesta<T[]>>(this.url, { params: aParams(consulta), context })
      .pipe(map((r) => ({ data: r.data, meta: r.meta ?? { page: 1, limit: r.data.length, total: r.data.length, totalPages: 1 } })));
  }

  /**
   * Colección completa (los stores con signals de la Fase 1 trabajan sobre la lista entera):
   * pide la primera página con el límite máximo y, si hay más, el resto en paralelo.
   */
  listar(filtros: object = {}, context?: HttpContext): Observable<T[]> {
    const pagina = (page: number) => this.listarPagina({ ...filtros, page, limit: LIMITE_MAXIMO }, context);
    return pagina(1).pipe(
      switchMap((primera) => {
        const resto = Array.from({ length: primera.meta.totalPages - 1 }, (_, i) => pagina(i + 2));
        return resto.length ? forkJoin(resto).pipe(map((otras) => [primera, ...otras])) : of([primera]);
      }),
      map((paginas) => paginas.flatMap((p) => p.data)),
    );
  }

  obtener(id: string, context?: HttpContext): Observable<T> {
    return this.http.get<ApiRespuesta<T>>(`${this.url}/${id}`, { context }).pipe(map((r) => r.data));
  }

  crear(datos: TDatos): Observable<T> {
    return this.http.post<ApiRespuesta<T>>(this.url, datos).pipe(map((r) => r.data));
  }

  actualizar(id: string, datos: TDatos): Observable<T> {
    return this.http.put<ApiRespuesta<T>>(`${this.url}/${id}`, datos).pipe(map((r) => r.data));
  }

  eliminar(id: string, context?: HttpContext): Observable<unknown> {
    return this.http.delete<ApiRespuesta<unknown>>(`${this.url}/${id}`, { context }).pipe(map((r) => r.data));
  }
}

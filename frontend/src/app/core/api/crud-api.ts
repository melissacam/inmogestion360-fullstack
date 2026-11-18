import { HttpClient, HttpContext, HttpParams } from '@angular/common/http';
import { inject } from '@angular/core';
import { map, type Observable } from 'rxjs';
import type { ApiRespuesta, Entidad } from '../models';

export const API_BASE = '/api';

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

  listar(filtros?: object, context?: HttpContext): Observable<T[]> {
    return this.http.get<ApiRespuesta<T[]>>(this.url, { params: aParams(filtros), context }).pipe(map((r) => r.data));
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

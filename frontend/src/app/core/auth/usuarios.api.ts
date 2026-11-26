import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { map, type Observable } from 'rxjs';
import { API_BASE, LIMITE_MAXIMO, aParams } from '../api/crud-api';
import type { ApiRespuesta } from '../models';
import type { Usuario, UsuarioDatos } from './sesion';

/** `/usuarios` (sólo admin). El servidor nunca devuelve el hash de la contraseña. */
@Injectable({ providedIn: 'root' })
export class UsuariosApi {
  private readonly http = inject(HttpClient);
  private readonly url = `${API_BASE}/usuarios`;

  listar(filtros: { q?: string; rol?: string } = {}): Observable<Usuario[]> {
    return this.http
      .get<ApiRespuesta<Usuario[]>>(this.url, { params: aParams({ ...filtros, limit: LIMITE_MAXIMO, sort: 'rol:asc,email:asc' }) })
      .pipe(map((r) => r.data));
  }

  crear(datos: UsuarioDatos): Observable<Usuario> {
    return this.http.post<ApiRespuesta<Usuario>>(this.url, datos).pipe(map((r) => r.data));
  }

  actualizar(id: string, datos: UsuarioDatos): Observable<Usuario> {
    return this.http.patch<ApiRespuesta<Usuario>>(`${this.url}/${id}`, datos).pipe(map((r) => r.data));
  }

  eliminar(id: string): Observable<unknown> {
    return this.http.delete(`${this.url}/${id}`);
  }
}

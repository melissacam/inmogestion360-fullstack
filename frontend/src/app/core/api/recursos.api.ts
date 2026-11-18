import { HttpClient, HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { map, type Observable } from 'rxjs';
import type {
  ApiRespuesta,
  Cliente,
  ClienteDatos,
  CrearVisitaDatos,
  Disponibilidad,
  Estadisticas,
  EstadoVisita,
  Inmueble,
  InmuebleDatos,
  InmuebleDetalle,
  Oficina,
  OficinaDatos,
  Propietario,
  PropietarioDatos,
  Visita,
} from '../models';
import { SIN_TOAST } from '../interceptors/http-context';
import { API_BASE, CrudApi, aParams } from './crud-api';

@Injectable({ providedIn: 'root' })
export class OficinasApi extends CrudApi<Oficina, OficinaDatos> {
  protected readonly recurso = 'oficinas';

  reasignar(id: string, nuevaOficinaId: string, relacion: 'responsable' | 'llaves' | 'ambas' = 'ambas') {
    return this.http
      .post<ApiRespuesta<{ responsableReasignados: number; llavesReasignadas: number }>>(`${this.url}/${id}/reasignar`, { nuevaOficinaId, relacion })
      .pipe(map((r) => r.data));
  }
}

@Injectable({ providedIn: 'root' })
export class PropietariosApi extends CrudApi<Propietario, PropietarioDatos> {
  protected readonly recurso = 'propietarios';

  reasignar(id: string, nuevoPropietarioId: string) {
    return this.http
      .post<ApiRespuesta<{ reasignados: number }>>(`${this.url}/${id}/reasignar`, { nuevoPropietarioId })
      .pipe(map((r) => r.data));
  }
}

@Injectable({ providedIn: 'root' })
export class ClientesApi extends CrudApi<Cliente, ClienteDatos> {
  protected readonly recurso = 'clientes';
}

export interface FichaInmueble {
  inmueble: InmuebleDetalle;
  visitas: (Visita & { cliente: Pick<Cliente, 'nombres' | 'apellidos' | 'cedula' | 'telefono' | 'email'> | null })[];
  resumen: { total: number; porEstado: Partial<Record<EstadoVisita, number>>; calificacionPromedio: number | null };
}

@Injectable({ providedIn: 'root' })
export class InmueblesApi extends CrudApi<Inmueble, InmuebleDatos> {
  protected readonly recurso = 'inmuebles';

  detalle(id: string): Observable<InmuebleDetalle> {
    return this.http.get<ApiRespuesta<InmuebleDetalle>>(`${this.url}/${id}`).pipe(map((r) => r.data));
  }

  ficha(id: string): Observable<FichaInmueble> {
    return this.http.get<ApiRespuesta<FichaInmueble>>(`${this.url}/${id}/ficha`).pipe(map((r) => r.data));
  }

  /** Para el validador asíncrono: sin toast (un fallo de red no debe molestar al escribir). */
  referenciaDisponible(referencia: string, excluirId?: string): Observable<boolean> {
    return this.http
      .get<ApiRespuesta<{ disponible: boolean }>>(`${this.url}/referencia/${encodeURIComponent(referencia)}/disponible`, {
        params: aParams({ excluirId }),
        context: new HttpContext().set(SIN_TOAST, true),
      })
      .pipe(map((r) => r.data.disponible));
  }
}

@Injectable({ providedIn: 'root' })
export class VisitasApi extends CrudApi<Visita, CrearVisitaDatos> {
  protected readonly recurso = 'visitas';

  disponibilidad(q: { inmuebleId: string; fecha: string; hora: string; clienteId?: string; excluirVisitaId?: string }) {
    return this.http
      .get<ApiRespuesta<Disponibilidad>>(`${this.url}/disponibilidad`, { params: aParams(q), context: new HttpContext().set(SIN_TOAST, true) })
      .pipe(map((r) => r.data));
  }

  reprogramar(id: string, datos: { fecha: string; hora: string; motivo?: string }): Observable<Visita> {
    return this.http.patch<ApiRespuesta<Visita>>(`${this.url}/${id}/reprogramar`, datos).pipe(map((r) => r.data));
  }

  cancelar(id: string, motivo = ''): Observable<Visita> {
    return this.http.patch<ApiRespuesta<Visita>>(`${this.url}/${id}/cancelar`, { motivo }).pipe(map((r) => r.data));
  }

  cambiarEstado(id: string, datos: { estado: 'realizada' | 'cancelada'; comentario?: string; calificacion?: number | null }) {
    return this.http.patch<ApiRespuesta<Visita>>(`${this.url}/${id}/estado`, datos).pipe(map((r) => r.data));
  }
}

@Injectable({ providedIn: 'root' })
export class EstadisticasApi {
  private readonly http = inject(HttpClient);

  obtener(): Observable<Estadisticas> {
    return this.http.get<ApiRespuesta<Estadisticas>>(`${API_BASE}/estadisticas`).pipe(map((r) => r.data));
  }
}

import { HttpClient, HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { map, type Observable } from 'rxjs';
import type {
  ApiRespuesta,
  Cliente,
  ClienteDatos,
  CrearVisitaDatos,
  Disponibilidad,
  DisponibilidadDia,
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

  /** Sin toast: la ficha muestra «Inmueble no encontrado» o el error en la propia página. */
  ficha(id: string): Observable<FichaInmueble> {
    return this.http
      .get<ApiRespuesta<FichaInmueble>>(`${this.url}/${encodeURIComponent(id)}/ficha`, { context: new HttpContext().set(SIN_TOAST, true) })
      .pipe(map((r) => r.data));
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

export interface ConsultaFranjas {
  inmuebleId: string;
  fecha: string;
  clienteId?: string;
  /** Al reprogramar: la propia visita no cuenta como conflicto (su franja sale como "actual"). */
  excluirVisitaId?: string;
}

@Injectable({ providedIn: 'root' })
export class VisitasApi extends CrudApi<Visita, CrearVisitaDatos> {
  protected readonly recurso = 'visitas';
  private readonly sinToast = () => new HttpContext().set(SIN_TOAST, true);

  /** Verificación de UNA franja antes de guardar (sin toast: el formulario muestra el resultado). */
  disponibilidad(q: ConsultaFranjas & { hora: string }) {
    return this.http
      .get<ApiRespuesta<Disponibilidad>>(`${this.url}/disponibilidad`, { params: aParams(q), context: this.sinToast() })
      .pipe(map((r) => r.data));
  }

  /** Las 20 franjas del día (libres / ocupadas / pasadas) para el selector. */
  franjas(q: ConsultaFranjas): Observable<DisponibilidadDia> {
    return this.http
      .get<ApiRespuesta<DisponibilidadDia>>(`${this.url}/disponibilidad`, { params: aParams(q), context: this.sinToast() })
      .pipe(map((r) => r.data));
  }

  programar(datos: CrearVisitaDatos, context?: HttpContext): Observable<Visita> {
    return this.http.post<ApiRespuesta<Visita>>(this.url, datos, { context }).pipe(map((r) => r.data));
  }

  reprogramar(id: string, datos: { fecha: string; hora: string; motivo?: string }, context?: HttpContext): Observable<Visita> {
    return this.http.patch<ApiRespuesta<Visita>>(`${this.url}/${id}/reprogramar`, datos, { context }).pipe(map((r) => r.data));
  }

  cancelar(id: string, motivo = '', context?: HttpContext): Observable<Visita> {
    return this.http.patch<ApiRespuesta<Visita>>(`${this.url}/${id}/cancelar`, { motivo }, { context }).pipe(map((r) => r.data));
  }

  cambiarEstado(
    id: string,
    datos: { estado: 'realizada' | 'cancelada'; comentario?: string; calificacion?: number | null },
    context?: HttpContext,
  ): Observable<Visita> {
    return this.http.patch<ApiRespuesta<Visita>>(`${this.url}/${id}/estado`, datos, { context }).pipe(map((r) => r.data));
  }
}

@Injectable({ providedIn: 'root' })
export class EstadisticasApi {
  private readonly http = inject(HttpClient);

  obtener(): Observable<Estadisticas> {
    return this.http.get<ApiRespuesta<Estadisticas>>(`${API_BASE}/estadisticas`).pipe(map((r) => r.data));
  }
}

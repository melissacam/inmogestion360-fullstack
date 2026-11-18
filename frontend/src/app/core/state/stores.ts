import { HttpContext } from '@angular/common/http';
import { Injectable, computed, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { ClientesApi, InmueblesApi, OficinasApi, PropietariosApi, VisitasApi, type ConsultaFranjas } from '../api/recursos.api';
import { SIN_TOAST } from '../interceptors/http-context';
import {
  ESTADOS_VISITA_ACTIVOS,
  ETIQUETA_TIPO,
  type Cliente,
  type ClienteDatos,
  type CrearVisitaDatos,
  type Inmueble,
  type InmuebleDatos,
  type Oficina,
  type OficinaDatos,
  type Propietario,
  type PropietarioDatos,
  type Visita,
} from '../models';
import { EntityStore } from './entity-store';

const porTexto = (a: string, b: string) => a.localeCompare(b, 'es', { sensitivity: 'base' });
const nombreCompleto = (p: { nombres: string; apellidos: string }) => `${p.apellidos} ${p.nombres}`;

export interface OpcionesAgenda {
  silencioso?: boolean;
}
const contexto = (o: OpcionesAgenda) => (o.silencioso ? new HttpContext().set(SIN_TOAST, true) : undefined);

/** Cuenta elementos por clave (p. ej. inmuebles por propietario). */
function contarPor<T>(items: readonly T[], clave: (item: T) => (string | null | undefined)[]): ReadonlyMap<string, number> {
  const mapa = new Map<string, number>();
  for (const item of items) {
    for (const k of new Set(clave(item))) if (k) mapa.set(k, (mapa.get(k) ?? 0) + 1);
  }
  return mapa;
}

@Injectable({ providedIn: 'root' })
export class VisitasStore extends EntityStore<Visita, CrearVisitaDatos> {
  protected readonly api = inject(VisitasApi);
  protected readonly coleccion = 'visitas';
  protected comparar(a: Visita, b: Visita) {
    return `${a.fecha} ${a.hora}`.localeCompare(`${b.fecha} ${b.hora}`);
  }
  protected textoBusqueda(v: Visita) {
    return [v.fecha, v.hora, v.estado, v.comentario, v.inmuebleSnapshot?.referencia].join(' ');
  }

  readonly activas = computed(() => this.items().filter((v) => ESTADOS_VISITA_ACTIVOS.includes(v.estado)));
  /** Visitas (todas) por cliente → la regla 6 impide borrar clientes con visitas. */
  readonly conteoPorCliente = computed(() => contarPor(this.items(), (v) => [v.clienteId]));
  /** Visitas activas por inmueble → la regla 6 impide borrar inmuebles con visitas activas. */
  readonly activasPorInmueble = computed(() => contarPor(this.activas(), (v) => [v.inmuebleId]));

  /** Visitas agrupadas por inmueble (la lista ya está en orden cronológico). */
  private readonly porInmueble = computed(() => {
    const mapa = new Map<string, Visita[]>();
    for (const v of this.items()) mapa.set(v.inmuebleId, [...(mapa.get(v.inmuebleId) ?? []), v]);
    return mapa;
  });

  /** Visitas de un inmueble: próximas (activas, de la más cercana a la más lejana) e historial (de la más reciente a la más antigua). */
  deInmueble(inmuebleId: string): { proximas: Visita[]; historial: Visita[]; total: number } {
    const todas = this.porInmueble().get(inmuebleId) ?? [];
    return {
      proximas: todas.filter((v) => ESTADOS_VISITA_ACTIVOS.includes(v.estado)),
      historial: todas.filter((v) => !ESTADOS_VISITA_ACTIVOS.includes(v.estado)).reverse(),
      total: todas.length,
    };
  }

  // Las operaciones de agenda aceptan `silencioso`: el formulario/diálogo muestra el
  // error (p. ej. el 409 de conflicto de horario) en su propio panel en lugar de un toast.
  // Tras cada una se sustituye la visita en la lista → dashboard, lista e historiales se recalculan al instante.

  async programar(datos: CrearVisitaDatos, opciones: OpcionesAgenda = {}): Promise<Visita> {
    this.exigirConexion();
    const v = await firstValueFrom(this.api.programar(datos, contexto(opciones)));
    this.insertarOReemplazar(v);
    return v;
  }

  async reprogramar(id: string, datos: { fecha: string; hora: string; motivo?: string }, opciones: OpcionesAgenda = {}): Promise<Visita> {
    this.exigirConexion();
    const v = await firstValueFrom(this.api.reprogramar(id, datos, contexto(opciones)));
    this.insertarOReemplazar(v);
    return v;
  }

  async cancelar(id: string, motivo = '', opciones: OpcionesAgenda = {}): Promise<Visita> {
    this.exigirConexion();
    const v = await firstValueFrom(this.api.cancelar(id, motivo, contexto(opciones)));
    this.insertarOReemplazar(v);
    return v;
  }

  async marcarRealizada(id: string, comentario: string, calificacion: number | null, opciones: OpcionesAgenda = {}): Promise<Visita> {
    this.exigirConexion();
    const v = await firstValueFrom(this.api.cambiarEstado(id, { estado: 'realizada', comentario, calificacion }, contexto(opciones)));
    this.insertarOReemplazar(v);
    return v;
  }

  /** Verifica UNA franja (consulta previa al guardar). Observable: se cancela si el usuario cambia de franja. */
  disponibilidad(q: ConsultaFranjas & { hora: string }) {
    return this.api.disponibilidad(q);
  }

  /** Estado de las franjas de un día (observable: el formulario cancela consultas obsoletas con switchMap). */
  franjasDelDia(q: ConsultaFranjas) {
    return this.api.franjas(q);
  }
}

@Injectable({ providedIn: 'root' })
export class InmueblesStore extends EntityStore<Inmueble, InmuebleDatos> {
  protected readonly api = inject(InmueblesApi);
  private readonly visitas = inject(VisitasStore);
  protected readonly coleccion = 'inmuebles';
  protected comparar(a: Inmueble, b: Inmueble) {
    return porTexto(a.referencia, b.referencia);
  }
  protected textoBusqueda(i: Inmueble) {
    return [i.referencia, ETIQUETA_TIPO[i.tipo], i.direccion, i.ciudad, i.canton, i.zona, i.descripcion].join(' ');
  }

  /** Ciudades presentes (para selectores de filtros). */
  readonly ciudades = computed(() => [...new Set(this.items().map((i) => i.ciudad))].sort(porTexto));
  readonly conteoPorPropietario = computed(() => contarPor(this.items(), (i) => [i.propietarioId]));
  /** Inmuebles en los que la oficina es responsable o custodia las llaves. */
  readonly conteoPorOficina = computed(() => contarPor(this.items(), (i) => [i.oficinaResponsableId, i.oficinaLlavesId]));

  /** Tras reasignaciones masivas en el backend, la lista local debe refrescarse. */
  refrescar() {
    return this.cargar(true);
  }

  /** Regla 7: el backend conserva las visitas históricas con un snapshot → se refresca el store de visitas. */
  override async eliminar(id: string, opciones: { silencioso?: boolean } = {}): Promise<void> {
    await super.eliminar(id, opciones);
    void this.visitas.cargar(true).catch(() => undefined);
  }
}

@Injectable({ providedIn: 'root' })
export class OficinasStore extends EntityStore<Oficina, OficinaDatos> {
  protected readonly api = inject(OficinasApi);
  private readonly inmuebles = inject(InmueblesStore);
  protected readonly coleccion = 'oficinas';
  protected comparar(a: Oficina, b: Oficina) {
    return porTexto(a.codigo, b.codigo);
  }
  protected textoBusqueda(o: Oficina) {
    return [o.codigo, o.nombre, o.ciudad, o.canton, o.direccion, o.responsable, o.email, o.telefono].join(' ');
  }

  /** Mueve los inmuebles de una oficina a otra (regla 6) y refresca la lista de inmuebles. */
  async reasignar(id: string, nuevaOficinaId: string, relacion: 'responsable' | 'llaves' | 'ambas' = 'ambas') {
    this.exigirConexion();
    const r = await firstValueFrom(this.api.reasignar(id, nuevaOficinaId, relacion));
    await this.inmuebles.refrescar();
    return r;
  }
}

@Injectable({ providedIn: 'root' })
export class PropietariosStore extends EntityStore<Propietario, PropietarioDatos> {
  protected readonly api = inject(PropietariosApi);
  private readonly inmuebles = inject(InmueblesStore);
  protected readonly coleccion = 'propietarios';
  protected comparar(a: Propietario, b: Propietario) {
    return porTexto(nombreCompleto(a), nombreCompleto(b));
  }
  protected textoBusqueda(p: Propietario) {
    return [p.cedula, p.nombres, p.apellidos, p.email, p.telefono, p.direccion].join(' ');
  }

  /** Mueve todos los inmuebles a otro propietario (regla 6) y refresca la lista de inmuebles. */
  async reasignar(id: string, nuevoPropietarioId: string) {
    this.exigirConexion();
    const r = await firstValueFrom(this.api.reasignar(id, nuevoPropietarioId));
    await this.inmuebles.refrescar();
    return r;
  }
}

@Injectable({ providedIn: 'root' })
export class ClientesStore extends EntityStore<Cliente, ClienteDatos> {
  protected readonly api = inject(ClientesApi);
  protected readonly coleccion = 'clientes';
  protected comparar(a: Cliente, b: Cliente) {
    return porTexto(nombreCompleto(a), nombreCompleto(b));
  }
  protected textoBusqueda(c: Cliente) {
    return [c.cedula, c.nombres, c.apellidos, c.email, c.telefono, c.preferencias?.notas].join(' ');
  }
}

/** Nombre "Apellidos Nombres" para listados ordenados. */
export { nombreCompleto };

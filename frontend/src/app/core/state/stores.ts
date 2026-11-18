import { Injectable, computed, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { ClientesApi, InmueblesApi, OficinasApi, PropietariosApi, VisitasApi } from '../api/recursos.api';
import {
  ESTADOS_VISITA_ACTIVOS,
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

@Injectable({ providedIn: 'root' })
export class OficinasStore extends EntityStore<Oficina, OficinaDatos> {
  protected readonly api = inject(OficinasApi);
  protected readonly coleccion = 'oficinas';
  protected comparar(a: Oficina, b: Oficina) {
    return porTexto(a.codigo, b.codigo);
  }

  async reasignar(id: string, nuevaOficinaId: string, relacion: 'responsable' | 'llaves' | 'ambas' = 'ambas') {
    this.exigirConexion();
    const r = await firstValueFrom(this.api.reasignar(id, nuevaOficinaId, relacion));
    return r;
  }
}

@Injectable({ providedIn: 'root' })
export class PropietariosStore extends EntityStore<Propietario, PropietarioDatos> {
  protected readonly api = inject(PropietariosApi);
  protected readonly coleccion = 'propietarios';
  protected comparar(a: Propietario, b: Propietario) {
    return porTexto(nombreCompleto(a), nombreCompleto(b));
  }

  async reasignar(id: string, nuevoPropietarioId: string) {
    this.exigirConexion();
    return firstValueFrom(this.api.reasignar(id, nuevoPropietarioId));
  }
}

@Injectable({ providedIn: 'root' })
export class ClientesStore extends EntityStore<Cliente, ClienteDatos> {
  protected readonly api = inject(ClientesApi);
  protected readonly coleccion = 'clientes';
  protected comparar(a: Cliente, b: Cliente) {
    return porTexto(nombreCompleto(a), nombreCompleto(b));
  }
}

@Injectable({ providedIn: 'root' })
export class InmueblesStore extends EntityStore<Inmueble, InmuebleDatos> {
  protected readonly api = inject(InmueblesApi);
  protected readonly coleccion = 'inmuebles';
  protected comparar(a: Inmueble, b: Inmueble) {
    return porTexto(a.referencia, b.referencia);
  }

  /** Ciudades presentes (para selectores de filtros). */
  readonly ciudades = computed(() => [...new Set(this.items().map((i) => i.ciudad))].sort(porTexto));

  /** Tras reasignaciones masivas en el backend, la lista local debe refrescarse. */
  refrescar() {
    return this.cargar(true);
  }
}

@Injectable({ providedIn: 'root' })
export class VisitasStore extends EntityStore<Visita, CrearVisitaDatos> {
  protected readonly api = inject(VisitasApi);
  protected readonly coleccion = 'visitas';
  protected comparar(a: Visita, b: Visita) {
    return `${a.fecha} ${a.hora}`.localeCompare(`${b.fecha} ${b.hora}`);
  }

  readonly activas = computed(() => this.items().filter((v) => ESTADOS_VISITA_ACTIVOS.includes(v.estado)));

  async reprogramar(id: string, datos: { fecha: string; hora: string; motivo?: string }): Promise<Visita> {
    this.exigirConexion();
    const v = await firstValueFrom(this.api.reprogramar(id, datos));
    this.insertarOReemplazar(v);
    return v;
  }

  async cancelar(id: string, motivo = ''): Promise<Visita> {
    this.exigirConexion();
    const v = await firstValueFrom(this.api.cancelar(id, motivo));
    this.insertarOReemplazar(v);
    return v;
  }

  async marcarRealizada(id: string, comentario?: string, calificacion?: number | null): Promise<Visita> {
    this.exigirConexion();
    const v = await firstValueFrom(this.api.cambiarEstado(id, { estado: 'realizada', comentario, calificacion }));
    this.insertarOReemplazar(v);
    return v;
  }

  disponibilidad(q: { inmuebleId: string; fecha: string; hora: string; clienteId?: string; excluirVisitaId?: string }) {
    return firstValueFrom(this.api.disponibilidad(q));
  }
}

import { Injectable, computed, inject } from '@angular/core';
import {
  ESTADOS_VISITA,
  ESTADOS_VISITA_ACTIVOS,
  ETIQUETA_ESTADO_VISITA,
  ETIQUETA_TIPO,
  type CambioVisita,
  type EstadoVisita,
  type TipoInmueble,
  type Visita,
} from '../models';
import { RelojService } from '../services/reloj.service';
import { esFutura, momentoLlego, type Instante } from '../utils/agenda';
import { normalizar, terminos } from '../utils/texto';
import { ClientesStore, InmueblesStore, VisitasStore, nombreCompleto } from './stores';

/** Visita lista para mostrar: con cliente e inmueble resueltos y las acciones que admite. */
export interface VisitaVista {
  readonly v: Visita;
  readonly cliente: { readonly id: string; readonly nombre: string; readonly cedula: string; readonly telefono: string } | null;
  readonly inmueble: {
    readonly id: string;
    readonly referencia: string;
    readonly tipo: TipoInmueble | null;
    readonly direccion: string;
    readonly ubicacion: string;
    /** Eliminado (regla 7): se muestra con los datos del snapshot y sin enlace. */
    readonly eliminado: boolean;
  };
  readonly activa: boolean;
  /** Fecha/hora posterior a ahora. */
  readonly futura: boolean;
  /** Activa con fecha/hora ≥ ahora: cuenta como «próxima» (misma definición que GET /api/estadisticas). */
  readonly proxima: boolean;
  /** Activa cuyo día ya llegó: hay que cerrarla (realizada o cancelada). */
  readonly porCerrar: boolean;
  readonly puedeReprogramar: boolean;
  readonly puedeCancelar: boolean;
  /** Sólo visitas activas cuya fecha + hora ya llegó (misma regla que el backend). */
  readonly puedeRealizar: boolean;
  /** Reprogramaciones registradas en historialCambios (de la más antigua a la más reciente). */
  readonly cambiosHorario: readonly CambioHorario[];
  /** Fecha (ISO) en que se registró la visita. */
  readonly registradaEn: string | null;
}

/** Un cambio de horario: de qué franja a cuál, cuándo y por qué. */
export interface CambioHorario {
  readonly cuando: string;
  readonly de: Instante;
  readonly a: Instante;
  readonly motivo: string;
}

/** Reconstruye los cambios de horario: la franja "a" es la "anterior" del cambio siguiente (o la actual). */
function cambiosDeHorario(v: Visita): CambioHorario[] {
  const reprogramaciones = v.historialCambios.filter((h): h is CambioVisita & { anterior: Instante } => h.accion === 'reprogramada' && !!h.anterior?.fecha && !!h.anterior?.hora);
  return reprogramaciones.map((h, n) => {
    const siguiente = reprogramaciones[n + 1]?.anterior;
    return {
      cuando: h.fecha,
      de: { fecha: h.anterior.fecha, hora: h.anterior.hora },
      a: siguiente ? { fecha: siguiente.fecha, hora: siguiente.hora } : { fecha: v.fecha, hora: v.hora },
      motivo: h.detalle.split('· Motivo:')[1]?.trim() ?? '',
    };
  });
}

export type OrdenVisitas = 'asc' | 'desc';

export interface CriteriosVisitas {
  estados: readonly EstadoVisita[];
  /** YYYY-MM-DD o '' */
  desde: string;
  hasta: string;
  q: string;
  orden: OrdenVisitas;
}

export const CRITERIOS_INICIALES: CriteriosVisitas = { estados: [], desde: '', hasta: '', q: '', orden: 'asc' };

export interface ResumenVisitas {
  total: number;
  porEstado: Record<EstadoVisita, number>;
  /** Activas con fecha/hora ≥ ahora (KPI "Visitas próximas"). */
  proximas: number;
  /** Activas cuyo día ya llegó y siguen sin cerrar. */
  porCerrar: number;
  calificacionPromedio: number | null;
}

const contarEstados = (lista: readonly VisitaVista[]) => {
  const conteo = Object.fromEntries(ESTADOS_VISITA.map((e) => [e, 0])) as Record<EstadoVisita, number>;
  for (const f of lista) conteo[f.v.estado]++;
  return conteo;
};

/** Resumen de una lista de visitas (dashboard, cabecera de la agenda e historiales). */
export function resumirVisitas(lista: readonly VisitaVista[]): ResumenVisitas {
  const calificadas = lista.map((f) => f.v.calificacion).filter((c): c is number => typeof c === 'number');
  return {
    total: lista.length,
    porEstado: contarEstados(lista),
    proximas: lista.filter((f) => f.proxima).length,
    porCerrar: lista.filter((f) => f.porCerrar).length,
    calificacionPromedio: calificadas.length ? Math.round((calificadas.reduce((a, b) => a + b, 0) / calificadas.length) * 10) / 10 : null,
  };
}

/**
 * Lógica de presentación y consulta de la agenda (sin estado propio): combina los
 * stores de visitas, clientes e inmuebles con el reloj y expone listas derivadas
 * con `computed()`. Las vistas sólo leen de aquí: no filtran ni ordenan por su cuenta.
 * Todo se calcula sobre COPIAS; la lista del store nunca se muta.
 */
@Injectable({ providedIn: 'root' })
export class AgendaService {
  private readonly visitas = inject(VisitasStore);
  private readonly clientes = inject(ClientesStore);
  private readonly inmuebles = inject(InmueblesStore);
  private readonly reloj = inject(RelojService);

  /** Todas las visitas resueltas, en orden cronológico ascendente. */
  readonly filas = computed<VisitaVista[]>(() => {
    const ahora = this.reloj.ahora();
    const clientes = this.clientes.porId();
    const inmuebles = this.inmuebles.porId();
    return this.visitas.items().map((v) => {
      const c = clientes.get(v.clienteId);
      const i = inmuebles.get(v.inmuebleId);
      const snap = v.inmuebleSnapshot;
      const activa = ESTADOS_VISITA_ACTIVOS.includes(v.estado);
      const futura = esFutura(v, ahora);
      const llego = momentoLlego(v, ahora);
      return {
        v,
        cliente: c ? { id: c._id, nombre: `${c.nombres} ${c.apellidos}`, cedula: c.cedula, telefono: c.telefono } : null,
        inmueble: i
          ? { id: i._id, referencia: i.referencia, tipo: i.tipo, direccion: i.direccion, ubicacion: `${i.zona}, ${i.ciudad}`, eliminado: false }
          : {
              id: v.inmuebleId,
              referencia: snap?.referencia ?? 'Inmueble eliminado',
              tipo: snap?.tipo ?? null,
              direccion: snap?.direccion ?? '',
              ubicacion: snap?.ciudad ?? '',
              eliminado: true,
            },
        activa,
        futura,
        proxima: activa && !esFutura(ahora, v),
        porCerrar: activa && esFutura(ahora, v),
        puedeReprogramar: activa,
        puedeCancelar: activa,
        puedeRealizar: activa && llego,
        cambiosHorario: cambiosDeHorario(v),
        registradaEn: v.historialCambios.find((h) => h.accion === 'creada')?.fecha ?? v.createdAt ?? null,
      } satisfies VisitaVista;
    });
  });

  /** Índice de búsqueda normalizado (cliente, cédula, referencia, dirección, comentarios). */
  private readonly indice = computed(() =>
    this.filas().map((f) => {
      const texto = [
        f.cliente?.nombre,
        f.cliente?.cedula,
        f.inmueble.referencia,
        f.inmueble.tipo ? ETIQUETA_TIPO[f.inmueble.tipo] : '',
        f.inmueble.direccion,
        f.inmueble.ubicacion,
        ETIQUETA_ESTADO_VISITA[f.v.estado],
        f.v.comentario,
        f.v.motivoCancelacion,
      ].join(' ');
      return [f, normalizar(texto)] as const;
    }),
  );

  /** Resumen global → KPI del dashboard y cabecera de la agenda (se recalcula con cada cambio). */
  readonly resumen = computed(() => resumirVisitas(this.filas()));

  /** Lista general filtrada (estado, rango de fechas y texto) y ordenada. Devuelve siempre un array nuevo. */
  filtrar(c: CriteriosVisitas): VisitaVista[] {
    const lista = this.filtrarSinEstado(c).filter((f) => !c.estados.length || c.estados.includes(f.v.estado));
    return c.orden === 'desc' ? lista.reverse() : lista;
  }

  /** Conteo por estado con el resto de filtros aplicados → número en cada chip de estado. */
  conteoPorEstado(c: CriteriosVisitas): Record<EstadoVisita, number> {
    return contarEstados(this.filtrarSinEstado(c));
  }

  private filtrarSinEstado(c: CriteriosVisitas): VisitaVista[] {
    const palabras = terminos(c.q);
    return this.indice()
      .filter(([f, texto]) => {
        if (c.desde && f.v.fecha < c.desde) return false;
        if (c.hasta && f.v.fecha > c.hasta) return false;
        return palabras.every((p) => texto.includes(p));
      })
      .map(([f]) => f);
  }

  /** Historial cronológico (ascendente) de un inmueble o de un cliente. */
  historial(tipo: 'inmueble' | 'cliente', id: string | null): VisitaVista[] {
    if (!id) return [];
    return this.filas().filter((f) => (tipo === 'inmueble' ? f.v.inmuebleId === id : f.v.clienteId === id));
  }

  /** Busca una fila por id de visita. */
  fila(id: string | null | undefined): VisitaVista | undefined {
    return id ? this.filas().find((f) => f.v._id === id) : undefined;
  }

  /** Texto "Apellidos Nombres" de un cliente del store (para selectores). */
  nombreCliente(id: string): string {
    const c = this.clientes.buscar(id);
    return c ? nombreCompleto(c) : 'Cliente eliminado';
  }
}

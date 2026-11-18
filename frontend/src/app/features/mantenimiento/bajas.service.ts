import { Injectable, inject, signal } from '@angular/core';
import { ApiError, ESTADOS_VISITA_ACTIVOS, type Cliente, type Inmueble, type Oficina, type Propietario } from '../../core/models';
import { ConfirmService } from '../../core/services/confirm.service';
import { ToastService } from '../../core/services/toast.service';
import { DatosService } from '../../core/state/datos.service';

export type RelacionOficina = 'responsable' | 'llaves';

/** Inmueble bloqueante tal como lo devuelve el 409 del backend (`details.inmuebles`). */
export interface InmuebleAsociado {
  _id: string;
  referencia: string;
  relacion?: RelacionOficina[];
}

export interface SolicitudReasignacion {
  entidad: 'propietario' | 'oficina';
  origenId: string;
  origenNombre: string;
  /** Mensaje del 409 del backend, tal cual. */
  mensaje: string;
  inmuebles: InmuebleAsociado[];
}

const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;

/**
 * Bajas con confirmación (diálogo propio) y gestión de la regla 6:
 * - Propietario / oficina con inmuebles → el backend responde 409 INTEGRITY con
 *   la lista de inmuebles → se abre el diálogo de reasignación (POST /:id/reasignar).
 * - Cliente con visitas / inmueble con visitas activas → 409 → toast con el motivo.
 */
@Injectable({ providedIn: 'root' })
export class BajasService {
  private readonly confirm = inject(ConfirmService);
  private readonly toast = inject(ToastService);
  private readonly datos = inject(DatosService);

  private readonly _reasignacion = signal<SolicitudReasignacion | null>(null);
  readonly reasignacion = this._reasignacion.asReadonly();

  cerrarReasignacion(): void {
    this._reasignacion.set(null);
  }

  async eliminarInmueble(i: Inmueble): Promise<boolean> {
    const visitas = this.datos.visitas.items().filter((v) => v.inmuebleId === i._id);
    const activas = visitas.filter((v) => ESTADOS_VISITA_ACTIVOS.includes(v.estado)).length;
    const historicas = visitas.length - activas;
    const detalle = activas
      ? `Tiene ${plural(activas, 'visita activa', 'visitas activas')}: el servidor no permitirá eliminarlo hasta cancelarlas o marcarlas como realizadas.`
      : historicas
        ? `Sus ${plural(historicas, 'visita histórica', 'visitas históricas')} se conservarán en el historial (regla 7).`
        : 'Esta acción no se puede deshacer.';
    return this.ejecutar({
      titulo: `¿Eliminar el inmueble ${i.referencia}?`,
      mensaje: `${i.direccion}, ${i.ciudad}. ${detalle}`,
      eliminar: () => this.datos.inmuebles.eliminar(i._id),
      exito: `Inmueble ${i.referencia} eliminado.`,
    });
  }

  async eliminarPropietario(p: Propietario): Promise<boolean> {
    const nombre = `${p.nombres} ${p.apellidos}`;
    const n = this.datos.inmuebles.conteoPorPropietario().get(p._id) ?? 0;
    return this.ejecutar({
      titulo: `¿Eliminar a ${nombre}?`,
      mensaje: n
        ? `Tiene ${plural(n, 'inmueble', 'inmuebles')} a su nombre. Si el servidor lo impide podrás reasignarlos a otro propietario.`
        : `Cédula ${p.cedula}. Esta acción no se puede deshacer.`,
      eliminar: () => this.datos.propietarios.eliminar(p._id, { silencioso: true }),
      exito: `Propietario ${nombre} eliminado.`,
      conflicto: (e) => this.abrirReasignacion('propietario', p._id, nombre, e),
    });
  }

  async eliminarOficina(o: Oficina): Promise<boolean> {
    const n = this.datos.inmuebles.conteoPorOficina().get(o._id) ?? 0;
    return this.ejecutar({
      titulo: `¿Eliminar la oficina ${o.codigo}?`,
      mensaje: n
        ? `Es responsable o custodia las llaves de ${plural(n, 'inmueble', 'inmuebles')}. Si el servidor lo impide podrás reasignarlos a otra oficina.`
        : `${o.nombre} (${o.ciudad}). Esta acción no se puede deshacer.`,
      eliminar: () => this.datos.oficinas.eliminar(o._id, { silencioso: true }),
      exito: `Oficina ${o.codigo} eliminada.`,
      conflicto: (e) => this.abrirReasignacion('oficina', o._id, `la oficina ${o.codigo}`, e),
    });
  }

  async eliminarCliente(c: Cliente): Promise<boolean> {
    const nombre = `${c.nombres} ${c.apellidos}`;
    const n = this.datos.visitas.conteoPorCliente().get(c._id) ?? 0;
    return this.ejecutar({
      titulo: `¿Eliminar a ${nombre}?`,
      mensaje: n
        ? `Tiene ${plural(n, 'visita registrada', 'visitas registradas')}: el servidor no permite eliminar clientes con historial de visitas.`
        : `Cédula ${c.cedula}. Esta acción no se puede deshacer.`,
      eliminar: () => this.datos.clientes.eliminar(c._id),
      exito: `Cliente ${nombre} eliminado.`,
    });
  }

  private async ejecutar(op: {
    titulo: string;
    mensaje: string;
    eliminar: () => Promise<void>;
    exito: string;
    /** Si se define, el 409 lo gestiona el llamador (y la petición va sin toast). */
    conflicto?: (e: ApiError) => void;
  }): Promise<boolean> {
    const ok = await this.confirm.preguntar({ titulo: op.titulo, mensaje: op.mensaje, confirmar: 'Eliminar', tono: 'danger' });
    if (!ok) return false;
    try {
      await op.eliminar();
      this.toast.success(op.exito, 'Eliminado');
      return true;
    } catch (e) {
      if (e instanceof ApiError && e.status === 409 && op.conflicto) {
        op.conflicto(e);
      } else if (e instanceof ApiError && op.conflicto && e.code !== 'READ_ONLY') {
        // La petición iba sin toast: se informa aquí del resto de errores.
        this.toast.error(e.message, 'No se pudo eliminar');
      }
      return false;
    }
  }

  private abrirReasignacion(entidad: SolicitudReasignacion['entidad'], origenId: string, origenNombre: string, e: ApiError): void {
    const detalles = (e.details ?? {}) as { inmuebles?: InmuebleAsociado[] };
    this._reasignacion.set({
      entidad,
      origenId,
      origenNombre,
      mensaje: e.message,
      inmuebles: (detalles.inmuebles ?? []).map((i) => ({ ...i, _id: String(i._id) })),
    });
  }
}

import { Injectable, signal } from '@angular/core';
import { CRITERIOS_INICIALES, type CriteriosVisitas } from '../../core/state/agenda.service';

export type SolicitudFormulario =
  | { modo: 'programar'; inmuebleId?: string | null; clienteId?: string | null }
  | { modo: 'reprogramar'; visitaId: string };

export interface SolicitudAccion {
  tipo: 'cancelar' | 'realizada';
  visitaId: string;
}

/**
 * Estado de interfaz de la sección Visitas (no de dominio):
 * - qué diálogo está abierto (programar / reprogramar / cancelar / realizada);
 * - los filtros de la lista general, que se conservan al ir y volver del historial.
 */
@Injectable({ providedIn: 'root' })
export class VisitasUi {
  private readonly _formulario = signal<SolicitudFormulario | null>(null);
  private readonly _accion = signal<SolicitudAccion | null>(null);
  readonly formulario = this._formulario.asReadonly();
  readonly accion = this._accion.asReadonly();

  readonly criterios = signal<CriteriosVisitas>(CRITERIOS_INICIALES);

  programar(pre: { inmuebleId?: string | null; clienteId?: string | null } = {}): void {
    this._accion.set(null);
    this._formulario.set({ modo: 'programar', ...pre });
  }
  reprogramar(visitaId: string): void {
    this._accion.set(null);
    this._formulario.set({ modo: 'reprogramar', visitaId });
  }
  cancelar(visitaId: string): void {
    this._formulario.set(null);
    this._accion.set({ tipo: 'cancelar', visitaId });
  }
  marcarRealizada(visitaId: string): void {
    this._formulario.set(null);
    this._accion.set({ tipo: 'realizada', visitaId });
  }
  cerrarFormulario(): void {
    this._formulario.set(null);
  }
  cerrarAccion(): void {
    this._accion.set(null);
  }

  limpiarFiltros(): void {
    this.criterios.update((c) => ({ ...CRITERIOS_INICIALES, orden: c.orden }));
  }
}

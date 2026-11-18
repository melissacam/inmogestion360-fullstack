import { Injectable, signal } from '@angular/core';

export interface OpcionesConfirmacion {
  titulo: string;
  mensaje: string;
  confirmar?: string;
  cancelar?: string;
  tono?: 'danger' | 'primary';
}

interface Solicitud extends Required<OpcionesConfirmacion> {
  resolver: (respuesta: boolean) => void;
}

/**
 * Diálogo de confirmación propio (sustituye a window.confirm).
 * `await confirm.preguntar({...})` → true si el usuario confirma.
 */
@Injectable({ providedIn: 'root' })
export class ConfirmService {
  private readonly _solicitud = signal<Solicitud | null>(null);
  readonly solicitud = this._solicitud.asReadonly();

  preguntar(opciones: OpcionesConfirmacion): Promise<boolean> {
    this._solicitud()?.resolver(false); // si había otra abierta, se cancela
    return new Promise<boolean>((resolver) => {
      this._solicitud.set({
        confirmar: 'Confirmar',
        cancelar: 'Cancelar',
        tono: 'primary',
        ...opciones,
        resolver,
      });
    });
  }

  responder(respuesta: boolean): void {
    const actual = this._solicitud();
    if (!actual) return;
    this._solicitud.set(null);
    actual.resolver(respuesta);
  }
}

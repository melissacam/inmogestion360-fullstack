import { Injectable, signal } from '@angular/core';

export type TipoToast = 'success' | 'error' | 'warning' | 'info';

export interface Toast {
  readonly id: number;
  readonly tipo: TipoToast;
  readonly titulo?: string;
  readonly mensaje: string;
}

const DURACION: Record<TipoToast, number> = { success: 3500, info: 4000, warning: 6000, error: 7000 };

/** Notificaciones efímeras. El contenedor (shared/ui/toast-container) las pinta con aria-live. */
@Injectable({ providedIn: 'root' })
export class ToastService {
  private siguienteId = 1;
  private readonly _toasts = signal<readonly Toast[]>([]);
  readonly toasts = this._toasts.asReadonly();

  mostrar(tipo: TipoToast, mensaje: string, titulo?: string): number {
    // Evita duplicados idénticos simultáneos (p. ej. varias peticiones fallando a la vez)
    const repetido = this._toasts().find((t) => t.tipo === tipo && t.mensaje === mensaje);
    if (repetido) return repetido.id;

    const id = this.siguienteId++;
    this._toasts.update((lista) => [...lista.slice(-3), { id, tipo, mensaje, titulo }]);
    setTimeout(() => this.cerrar(id), DURACION[tipo]);
    return id;
  }

  success(mensaje: string, titulo?: string) {
    return this.mostrar('success', mensaje, titulo);
  }
  error(mensaje: string, titulo?: string) {
    return this.mostrar('error', mensaje, titulo);
  }
  warning(mensaje: string, titulo?: string) {
    return this.mostrar('warning', mensaje, titulo);
  }
  info(mensaje: string, titulo?: string) {
    return this.mostrar('info', mensaje, titulo);
  }

  cerrar(id: number): void {
    this._toasts.update((lista) => lista.filter((t) => t.id !== id));
  }
}

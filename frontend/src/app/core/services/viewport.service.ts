import { DestroyRef, Injectable, inject, signal } from '@angular/core';

/** Mismo corte que el mixin SCSS `mobile` (< 768 px). */
const CONSULTA_MOVIL = '(max-width: 767.98px)';

/** Punto de quiebre móvil como signal (para cambiar de componente, no sólo de estilos). */
@Injectable({ providedIn: 'root' })
export class ViewportService {
  private readonly mq = matchMedia(CONSULTA_MOVIL);
  private readonly _movil = signal(this.mq.matches);
  readonly movil = this._movil.asReadonly();

  constructor() {
    const alCambiar = (e: MediaQueryListEvent) => this._movil.set(e.matches);
    this.mq.addEventListener('change', alCambiar);
    inject(DestroyRef).onDestroy(() => this.mq.removeEventListener('change', alCambiar));
  }
}

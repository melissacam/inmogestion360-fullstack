import { DestroyRef, Injectable, inject, signal } from '@angular/core';
import { ahoraEcuador, type Instante } from '../utils/agenda';

const INTERVALO_MS = 30_000;

/**
 * Reloj compartido (hora de Ecuador) como signal. Los `computed()` que dependen
 * del momento actual —visitas próximas, "por cerrar", franjas pasadas— se
 * recalculan solos al cambiar el minuto, sin recargar la página.
 */
@Injectable({ providedIn: 'root' })
export class RelojService {
  private readonly _ahora = signal<Instante>(ahoraEcuador(), { equal: (a, b) => a.fecha === b.fecha && a.hora === b.hora });
  readonly ahora = this._ahora.asReadonly();

  constructor() {
    const id = setInterval(() => this._ahora.set(ahoraEcuador()), INTERVALO_MS);
    inject(DestroyRef).onDestroy(() => clearInterval(id));
  }
}

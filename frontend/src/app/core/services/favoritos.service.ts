import { Injectable, computed, inject, signal } from '@angular/core';
import { StorageService } from './storage.service';

const CLAVE = 'favoritos';

/**
 * Favoritos del usuario (ids de inmuebles) persistidos en localStorage (RF-10).
 * Un Set inmutable en un signal: cada cambio crea un Set nuevo → las vistas se refrescan solas.
 */
@Injectable({ providedIn: 'root' })
export class FavoritosService {
  private readonly storage = inject(StorageService);

  private readonly _ids = signal<ReadonlySet<string>>(new Set(this.leerGuardados()));
  readonly ids = computed(() => [...this._ids()]);
  readonly total = computed(() => this._ids().size);

  es(id: string): boolean {
    return this._ids().has(id);
  }

  /** Añade o quita; devuelve `true` si quedó marcado como favorito. */
  alternar(id: string): boolean {
    const siguiente = new Set(this._ids());
    const marcado = !siguiente.delete(id);
    if (marcado) siguiente.add(id);
    this._ids.set(siguiente);
    this.storage.guardar(CLAVE, [...siguiente]);
    return marcado;
  }

  /** Lo guardado puede estar corrupto o haber sido editado a mano: sólo se aceptan strings. */
  private leerGuardados(): string[] {
    const crudo = this.storage.leer<unknown>(CLAVE, []);
    return Array.isArray(crudo) ? crudo.filter((x): x is string => typeof x === 'string') : [];
  }
}

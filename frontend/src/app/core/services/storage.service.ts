import { Injectable } from '@angular/core';

const PREFIJO = 'ig360:';

/**
 * Acceso seguro a localStorage. TODO acceso va envuelto en try/catch: en modo
 * privado, con almacenamiento bloqueado o lleno, la app sigue funcionando.
 * Se usa para favoritos, filtros guardados, preferencias y caché de colecciones.
 */
@Injectable({ providedIn: 'root' })
export class StorageService {
  leer<T>(clave: string, porDefecto: T): T {
    try {
      const crudo = localStorage.getItem(PREFIJO + clave);
      return crudo === null ? porDefecto : (JSON.parse(crudo) as T);
    } catch {
      return porDefecto;
    }
  }

  guardar(clave: string, valor: unknown): boolean {
    try {
      localStorage.setItem(PREFIJO + clave, JSON.stringify(valor));
      return true;
    } catch {
      return false; // cuota excedida o almacenamiento no disponible
    }
  }

  eliminar(clave: string): void {
    try {
      localStorage.removeItem(PREFIJO + clave);
    } catch {
      /* sin almacenamiento: nada que borrar */
    }
  }

  /**
   * Fase 2: localStorage sólo guarda preferencias de UI, favoritos y filtros guardados.
   * Borra las copias de datos de negocio (`cache:*`) que dejó la Fase 1 en este navegador.
   */
  constructor() {
    try {
      Object.keys(localStorage)
        .filter((k) => k.startsWith(PREFIJO + 'cache:'))
        .forEach((k) => localStorage.removeItem(k));
    } catch {
      /* sin almacenamiento: nada que limpiar */
    }
  }
}

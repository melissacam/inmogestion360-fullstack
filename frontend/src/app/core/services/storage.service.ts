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

  // ── Caché de la última respuesta de cada colección (modo sin conexión) ──
  guardarCache<T>(coleccion: string, datos: readonly T[]): void {
    this.guardar(`cache:${coleccion}`, { guardadoEn: new Date().toISOString(), datos });
  }

  leerCache<T>(coleccion: string): { guardadoEn: string; datos: T[] } | null {
    return this.leer<{ guardadoEn: string; datos: T[] } | null>(`cache:${coleccion}`, null);
  }
}

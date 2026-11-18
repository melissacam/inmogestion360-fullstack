import { Injectable, effect, inject, signal } from '@angular/core';
import { aParams, desdeParams, type FiltrosConsulta } from '../utils/consultas';
import { normalizar } from '../utils/texto';
import type { Orden } from '../state/catalogo.store';
import { StorageService } from './storage.service';

export interface FiltroGuardado {
  readonly id: string;
  readonly nombre: string;
  readonly filtros: FiltrosConsulta;
  readonly orden: Orden;
  readonly creadoEn: string;
}

/** En localStorage se guarda la forma de query params: compacta y re-saneada al leer. */
interface FiltroPersistido {
  id: string;
  nombre: string;
  params: Record<string, string>;
  creadoEn: string;
}

const CLAVE = 'filtros-guardados';
export const MAX_NOMBRE = 40;

/**
 * Filtros guardados con nombre (RF-07, extra): guardar, aplicar, renombrar y eliminar.
 * Persisten en localStorage vía StorageService (todo acceso va en try/catch). Al leer
 * se descarta lo que no tenga la forma esperada y los filtros se sanean con `desdeParams`.
 */
@Injectable({ providedIn: 'root' })
export class FiltrosService {
  private readonly storage = inject(StorageService);
  private readonly _guardados = signal<readonly FiltroGuardado[]>(this.leer());
  readonly guardados = this._guardados.asReadonly();

  constructor() {
    effect(() => {
      const persistidos: FiltroPersistido[] = this._guardados().map((g) => ({
        id: g.id,
        nombre: g.nombre,
        creadoEn: g.creadoEn,
        params: aParams({ filtros: g.filtros, orden: g.orden, caso: null, inmueble: null }),
      }));
      this.storage.guardar(CLAVE, persistidos);
    });
  }

  /** Mensaje de error del nombre, o null si es válido (no vacío, ≤ 40 caracteres, sin repetir). */
  validarNombre(nombre: string, excluirId?: string): string | null {
    const limpio = nombre.trim();
    if (!limpio) return 'Escribe un nombre para la consulta';
    if (limpio.length > MAX_NOMBRE) return `Máximo ${MAX_NOMBRE} caracteres`;
    if (this._guardados().some((g) => g.id !== excluirId && normalizar(g.nombre) === normalizar(limpio))) return 'Ya existe una consulta con ese nombre';
    return null;
  }

  guardar(nombre: string, filtros: FiltrosConsulta, orden: Orden): FiltroGuardado {
    const error = this.validarNombre(nombre);
    if (error) throw new Error(error);
    const nuevo: FiltroGuardado = { id: crypto.randomUUID(), nombre: nombre.trim(), filtros, orden, creadoEn: new Date().toISOString() };
    this._guardados.update((l) => [nuevo, ...l]);
    return nuevo;
  }

  renombrar(id: string, nombre: string): void {
    const error = this.validarNombre(nombre, id);
    if (error) throw new Error(error);
    this._guardados.update((l) => l.map((g) => (g.id === id ? { ...g, nombre: nombre.trim() } : g)));
  }

  eliminar(id: string): void {
    this._guardados.update((l) => l.filter((g) => g.id !== id));
  }

  private leer(): FiltroGuardado[] {
    const crudo = this.storage.leer<unknown>(CLAVE, []);
    if (!Array.isArray(crudo)) return [];
    return crudo
      .filter(
        (x): x is FiltroPersistido =>
          !!x && typeof x === 'object' && typeof x.id === 'string' && typeof x.nombre === 'string' && !!x.params && typeof x.params === 'object',
      )
      .map((x) => {
        // Sólo valores string: un localStorage editado a mano no puede romper el saneado.
        const params = Object.fromEntries(Object.entries(x.params).filter(([, v]) => typeof v === 'string')) as Record<string, string>;
        const { filtros, orden } = desdeParams(params);
        return { id: x.id, nombre: x.nombre.slice(0, MAX_NOMBRE), filtros, orden, creadoEn: typeof x.creadoEn === 'string' ? x.creadoEn : '' };
      });
  }
}

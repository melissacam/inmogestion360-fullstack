import { HttpContext } from '@angular/common/http';
import { computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import type { CrudApi } from '../api/crud-api';
import { SIN_TOAST } from '../interceptors/http-context';
import { ApiError, type Entidad } from '../models';
import { StorageService } from '../services/storage.service';
import { ToastService } from '../services/toast.service';

export type OrigenDatos = 'api' | 'cache' | 'ninguno';

/**
 * Store genérico basado en signals para una colección.
 *
 * - La lista tipada es PRIVADA (`_items`) y sólo se expone como signal de solo lectura.
 * - Cada operación CRUD llama a la API y, al confirmar el backend, sustituye la lista
 *   por una NUEVA (inmutabilidad) → todos los `computed()` que dependen de ella
 *   (catálogo, consultas, dashboard) se recalculan solos.
 * - Si el backend no responde al cargar, usa la última respuesta cacheada en
 *   localStorage y pasa a modo solo lectura (`origen() === 'cache'`).
 */
export abstract class EntityStore<T extends Entidad, TDatos> {
  protected abstract readonly api: CrudApi<T, TDatos>;
  /** Nombre de la colección (clave de caché y textos). */
  protected abstract readonly coleccion: string;
  /** Orden canónico de la lista. */
  protected abstract comparar(a: T, b: T): number;

  protected readonly storage = inject(StorageService);
  protected readonly toast = inject(ToastService);

  private readonly _items = signal<readonly T[]>([]);
  private readonly _cargando = signal(false);
  private readonly _origen = signal<OrigenDatos>('ninguno');
  private readonly _sincronizadoEn = signal<string | null>(null);
  private enCurso: Promise<void> | null = null;

  readonly items = this._items.asReadonly();
  readonly cargando = this._cargando.asReadonly();
  readonly origen = this._origen.asReadonly();
  readonly sincronizadoEn = this._sincronizadoEn.asReadonly();

  readonly cargado = computed(() => this._origen() !== 'ninguno');
  readonly soloLectura = computed(() => this._origen() === 'cache');
  readonly total = computed(() => this._items().length);
  readonly porId = computed(() => new Map(this._items().map((i) => [i._id, i] as const)));

  buscar(id: string | null | undefined): T | undefined {
    return id ? this.porId().get(id) : undefined;
  }

  /** Carga la colección (una sola vez salvo `forzar`); peticiones concurrentes comparten la misma promesa. */
  cargar(forzar = false): Promise<void> {
    if (this.enCurso) return this.enCurso;
    if (this._origen() === 'api' && !forzar) return Promise.resolve();
    this.enCurso = this.ejecutarCarga().finally(() => (this.enCurso = null));
    return this.enCurso;
  }

  private async ejecutarCarga(): Promise<void> {
    this._cargando.set(true);
    try {
      const datos = await firstValueFrom(this.api.listar({}, new HttpContext().set(SIN_TOAST, true)));
      this.establecer(datos);
      this._origen.set('api');
      this._sincronizadoEn.set(new Date().toISOString());
    } catch (e) {
      const cache = this.storage.leerCache<T>(this.coleccion);
      if (cache) {
        this._items.set([...cache.datos].sort((a, b) => this.comparar(a, b)));
        this._origen.set('cache');
        this._sincronizadoEn.set(cache.guardadoEn);
      } else if (this._origen() === 'ninguno') {
        this.toast.error(`No se pudieron cargar ${this.coleccion} y no hay copia local.`, 'Sin conexión');
      }
      if (!(e instanceof ApiError) || !e.sinConexion) throw e;
    } finally {
      this._cargando.set(false);
    }
  }

  async crear(datos: TDatos): Promise<T> {
    this.exigirConexion();
    const nuevo = await firstValueFrom(this.api.crear(datos));
    this.insertarOReemplazar(nuevo);
    return nuevo;
  }

  async actualizar(id: string, datos: TDatos): Promise<T> {
    this.exigirConexion();
    const actualizado = await firstValueFrom(this.api.actualizar(id, datos));
    this.insertarOReemplazar(actualizado);
    return actualizado;
  }

  async eliminar(id: string): Promise<void> {
    this.exigirConexion();
    await firstValueFrom(this.api.eliminar(id));
    this.quitar(id);
  }

  // ── Mutaciones locales (siempre generan una lista nueva) ──
  protected establecer(datos: readonly T[]): void {
    const ordenados = [...datos].sort((a, b) => this.comparar(a, b));
    this._items.set(ordenados);
    this.storage.guardarCache(this.coleccion, ordenados);
  }

  protected insertarOReemplazar(item: T): void {
    const sinEl = this._items().filter((i) => i._id !== item._id);
    this.establecer([...sinEl, item]);
  }

  protected quitar(id: string): void {
    this.establecer(this._items().filter((i) => i._id !== id));
  }

  protected exigirConexion(): void {
    if (this.soloLectura()) {
      const msg = 'Sin conexión con el servidor: los datos mostrados son una copia local (solo lectura).';
      this.toast.warning(msg, 'Modo solo lectura');
      throw new ApiError(0, 'READ_ONLY', msg);
    }
  }
}

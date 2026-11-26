import { HttpContext } from '@angular/common/http';
import { computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import type { CrudApi } from '../api/crud-api';
import { SIN_TOAST } from '../interceptors/http-context';
import { ApiError, type Entidad } from '../models';
import { ToastService } from '../services/toast.service';
import { normalizar, terminos } from '../utils/texto';

/** `sin-conexion`: la carga falló por red; no se muestran datos (la BD es la única fuente de verdad). */
export type OrigenDatos = 'api' | 'sin-conexion' | 'ninguno';

/**
 * Store genérico basado en signals para una colección.
 *
 * - La lista tipada es PRIVADA (`_items`) y sólo se expone como signal de solo lectura.
 * - Cada operación CRUD llama a la API y, al confirmar el backend, sustituye la lista
 *   por una NUEVA (inmutabilidad) → todos los `computed()` que dependen de ella
 *   (catálogo, consultas, dashboard) se recalculan solos.
 * - Fase 2: la base de datos es la única fuente de verdad. Si el backend no responde, la
 *   colección queda vacía y la app muestra el aviso «Sin conexión» (`soloLectura()`):
 *   no se guardan ni se muestran copias locales de datos de negocio.
 */
export abstract class EntityStore<T extends Entidad, TDatos> {
  protected abstract readonly api: CrudApi<T, TDatos>;
  /** Nombre de la colección (clave de caché y textos). */
  protected abstract readonly coleccion: string;
  /** Orden canónico de la lista. */
  protected abstract comparar(a: T, b: T): number;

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
  /** Sin conexión con la API: se bloquean las acciones de escritura hasta reintentar. */
  readonly soloLectura = computed(() => this._origen() === 'sin-conexion');
  readonly total = computed(() => this._items().length);
  readonly porId = computed(() => new Map(this._items().map((i) => [i._id, i] as const)));

  buscar(id: string | null | undefined): T | undefined {
    return id ? this.porId().get(id) : undefined;
  }

  /** Olvida los datos (cierre de sesión o cambio de usuario: cada rol ve datos distintos). */
  vaciar(): void {
    this._items.set([]);
    this._origen.set('ninguno');
    this._sincronizadoEn.set(null);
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
      if (e instanceof ApiError && e.sinConexion) {
        this._items.set([]);
        this._origen.set('sin-conexion');
      } else if (e instanceof ApiError && (e.status === 401 || e.status === 403)) {
        this._items.set([]);
        this._origen.set('ninguno');
      } else {
        this.toast.error(`No se pudieron cargar ${this.coleccion}: ${e instanceof Error ? e.message : 'error inesperado'}`);
        throw e;
      }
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

  /**
   * Elimina en el backend y, si responde OK, quita el elemento de la lista.
   * `silencioso`: el interceptor no muestra toast (el llamador presenta el error,
   * p. ej. el 409 de integridad dentro del diálogo de reasignación).
   */
  async eliminar(id: string, opciones: { silencioso?: boolean } = {}): Promise<void> {
    this.exigirConexion();
    const context = opciones.silencioso ? new HttpContext().set(SIN_TOAST, true) : undefined;
    await firstValueFrom(this.api.eliminar(id, context));
    this.quitar(id);
  }

  // ── Búsqueda textual (sobre una COPIA de la lista; la original no se muta) ──
  /** Texto en el que se busca cada elemento (referencia, nombre, cédula…). */
  protected abstract textoBusqueda(item: T): string;

  /** Índice normalizado (sin tildes, minúsculas); se recalcula sólo si cambia la lista. */
  private readonly indiceBusqueda = computed(() => this._items().map((i) => [i, normalizar(this.textoBusqueda(i))] as const));

  /** Elementos que contienen TODAS las palabras de la consulta. Siempre devuelve un array nuevo. */
  filtrarPorTexto(consulta: string): T[] {
    const palabras = terminos(consulta);
    if (!palabras.length) return [...this._items()];
    return this.indiceBusqueda()
      .filter(([, texto]) => palabras.every((p) => texto.includes(p)))
      .map(([item]) => item);
  }

  // ── Mutaciones locales (siempre generan una lista nueva) ──
  protected establecer(datos: readonly T[]): void {
    const ordenados = [...datos].sort((a, b) => this.comparar(a, b));
    this._items.set(ordenados);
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
      const msg = 'Sin conexión con el servidor: reintente cuando la API esté disponible.';
      this.toast.warning(msg, 'Sin conexión');
      throw new ApiError(0, 'READ_ONLY', msg);
    }
  }
}

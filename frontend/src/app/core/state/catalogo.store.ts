import { Injectable, computed, inject, signal } from '@angular/core';
import type { Inmueble } from '../models';
import { FavoritosService } from '../services/favoritos.service';
import { PreferenciasService, type PreferenciasUI, type VistaCatalogo } from '../services/preferencias.service';
import { InmueblesStore } from './stores';

export type CampoOrden = 'referencia' | 'venta' | 'alquiler' | 'superficie';
export type Direccion = 'asc' | 'desc';
export interface Orden {
  readonly campo: CampoOrden;
  readonly dir: Direccion;
}
export type TamanoPagina = PreferenciasUI['tamanoPagina'];

export const TAMANOS_PAGINA: readonly TamanoPagina[] = [6, 12, 24];
export const ORDEN_POR_DEFECTO: Orden = { campo: 'referencia', dir: 'asc' };

export const OPCIONES_ORDEN: readonly { readonly orden: Orden; readonly texto: string }[] = [
  { orden: { campo: 'referencia', dir: 'asc' }, texto: 'Referencia (A–Z)' },
  { orden: { campo: 'venta', dir: 'asc' }, texto: 'Precio de venta: menor a mayor' },
  { orden: { campo: 'venta', dir: 'desc' }, texto: 'Precio de venta: mayor a menor' },
  { orden: { campo: 'alquiler', dir: 'asc' }, texto: 'Canon de alquiler: menor a mayor' },
  { orden: { campo: 'alquiler', dir: 'desc' }, texto: 'Canon de alquiler: mayor a menor' },
  { orden: { campo: 'superficie', dir: 'asc' }, texto: 'Superficie: menor a mayor' },
  { orden: { campo: 'superficie', dir: 'desc' }, texto: 'Superficie: mayor a menor' },
];

/** "venta-asc" ⇄ { campo: 'venta', dir: 'asc' } (para el <select>). */
export const claveOrden = (o: Orden) => `${o.campo}-${o.dir}`;

/**
 * Valor por el que se ordena. `null` = el inmueble no tiene ese precio:
 * precio de venta sólo si se vende (venta/ambas) y canon sólo si se alquila (alquiler/ambas).
 */
function valorOrden(i: Inmueble, campo: Exclude<CampoOrden, 'referencia'>): number | null {
  switch (campo) {
    case 'venta':
      return i.modalidad !== 'alquiler' ? (i.precio.venta ?? null) : null;
    case 'alquiler':
      return i.modalidad !== 'venta' ? (i.precio.alquilerMensual ?? null) : null;
    case 'superficie':
      return i.superficie;
  }
}

const porReferencia = (a: Inmueble, b: Inmueble) => a.referencia.localeCompare(b.referencia, 'es', { numeric: true });

/**
 * Ordena una COPIA de la lista. Los inmuebles sin el precio elegido (p. ej. los que
 * sólo se alquilan al ordenar por precio de venta) van SIEMPRE al final, en ambos sentidos.
 * Empates → por referencia, para que el orden sea estable y predecible.
 */
export function ordenarInmuebles(lista: readonly Inmueble[], orden: Orden): Inmueble[] {
  const signo = orden.dir === 'asc' ? 1 : -1;
  if (orden.campo === 'referencia') return [...lista].sort((a, b) => signo * porReferencia(a, b));
  const campo = orden.campo;
  return [...lista].sort((a, b) => {
    const va = valorOrden(a, campo);
    const vb = valorOrden(b, campo);
    if (va === null || vb === null) return va === vb ? porReferencia(a, b) : va === null ? 1 : -1;
    return signo * (va - vb) || porReferencia(a, b);
  });
}

/** ¿El inmueble queda en el grupo "sin este precio" del orden actual? (para rotularlo en la vista). */
export function sinValorDeOrden(i: Inmueble, orden: Orden): boolean {
  return orden.campo !== 'referencia' && valorOrden(i, orden.campo) === null;
}

/**
 * Estado del catálogo (RF-03 / RF-05): búsqueda, orden, paginación y vista.
 * Toda la lógica vive aquí; la vista sólo pinta `visibles()` y llama a los métodos.
 * Al buscar, ordenar o cambiar el tamaño de página se vuelve a la página 1.
 * Vista y tamaño de página se guardan en localStorage vía PreferenciasService.
 */
@Injectable({ providedIn: 'root' })
export class CatalogoStore {
  private readonly inmuebles = inject(InmueblesStore);
  private readonly preferencias = inject(PreferenciasService);
  private readonly favoritos = inject(FavoritosService);

  private readonly _busqueda = signal('');
  private readonly _orden = signal<Orden>(ORDEN_POR_DEFECTO);
  private readonly _pagina = signal(1);
  private readonly _soloFavoritos = signal(false);

  readonly busqueda = this._busqueda.asReadonly();
  readonly soloFavoritos = this._soloFavoritos.asReadonly();
  readonly orden = this._orden.asReadonly();
  readonly vista = computed<VistaCatalogo>(() => (this.preferencias.prefs().vistaCatalogo === 'tabla' ? 'tabla' : 'tarjetas'));
  /** Un valor guardado inválido (editado a mano) cae al de por defecto. */
  readonly tamanoPagina = computed<TamanoPagina>(() => {
    const t = this.preferencias.prefs().tamanoPagina;
    return TAMANOS_PAGINA.includes(t) ? t : 12;
  });

  readonly resultados = computed(() => {
    const porTexto = this.inmuebles.filtrarPorTexto(this._busqueda());
    const lista = this._soloFavoritos() ? porTexto.filter((i) => this.favoritos.es(i._id)) : porTexto;
    return ordenarInmuebles(lista, this._orden());
  });
  /** Favoritos que siguen existiendo (un favorito puede referirse a un inmueble ya eliminado). */
  readonly totalFavoritos = computed(() => this.inmuebles.items().filter((i) => this.favoritos.es(i._id)).length);
  readonly total = computed(() => this.resultados().length);
  readonly totalPaginas = computed(() => Math.max(1, Math.ceil(this.total() / this.tamanoPagina())));
  /** Si la lista encoge (bajas, búsqueda) la página nunca queda fuera de rango. */
  readonly pagina = computed(() => Math.min(this._pagina(), this.totalPaginas()));
  readonly visibles = computed(() => {
    const inicio = (this.pagina() - 1) * this.tamanoPagina();
    return this.resultados().slice(inicio, inicio + this.tamanoPagina());
  });
  readonly rango = computed(() => {
    const desde = this.total() ? (this.pagina() - 1) * this.tamanoPagina() + 1 : 0;
    return { desde, hasta: Math.min(desde + this.tamanoPagina() - 1, this.total()) };
  });
  readonly filtrando = computed(() => this._busqueda().trim() !== '' || this._soloFavoritos());
  /** Cuántos resultados carecen del precio por el que se ordena (se muestran al final). */
  readonly sinPrecioDeOrden = computed(() => this.resultados().filter((i) => sinValorDeOrden(i, this._orden())).length);

  buscar(texto: string): void {
    if (texto === this._busqueda()) return;
    this._busqueda.set(texto);
    this._pagina.set(1);
  }

  ordenar(orden: Orden): void {
    this._orden.set(orden);
    this._pagina.set(1);
  }

  ordenarPorClave(clave: string): void {
    const opcion = OPCIONES_ORDEN.find((o) => claveOrden(o.orden) === clave);
    if (opcion) this.ordenar(opcion.orden);
  }

  /** Cabeceras de la tabla: primer clic asc, segundo desc. */
  alternarOrden(campo: CampoOrden): void {
    const actual = this._orden();
    this.ordenar({ campo, dir: actual.campo === campo && actual.dir === 'asc' ? 'desc' : 'asc' });
  }

  irAPagina(pagina: number): void {
    this._pagina.set(Math.min(Math.max(1, Math.trunc(pagina) || 1), this.totalPaginas()));
  }

  cambiarTamanoPagina(tamano: number): void {
    const t = TAMANOS_PAGINA.find((x) => x === tamano);
    if (!t) return;
    this.preferencias.actualizar({ tamanoPagina: t });
    this._pagina.set(1);
  }

  cambiarVista(vista: VistaCatalogo): void {
    this.preferencias.actualizar({ vistaCatalogo: vista });
  }

  /** Filtro «Solo favoritos» (también desde la navbar: /catalogo?favoritos=1). */
  fijarSoloFavoritos(activo: boolean): void {
    this._soloFavoritos.set(activo);
    this._pagina.set(1);
  }

  limpiar(): void {
    this._soloFavoritos.set(false);
    this._busqueda.set('');
    this._orden.set(ORDEN_POR_DEFECTO);
    this._pagina.set(1);
  }

  sinValorDeOrden(i: Inmueble): boolean {
    return sinValorDeOrden(i, this._orden());
  }
}

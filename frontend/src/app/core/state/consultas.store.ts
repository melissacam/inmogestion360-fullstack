import { Injectable, computed, inject, signal } from '@angular/core';
import { ESTADOS_SIN_VISITAS, type EquipamientoVilla, type Inmueble } from '../models';
import { PreferenciasService, type VistaCatalogo } from '../services/preferencias.service';
import {
  FILTROS_VACIOS,
  aParams,
  desdeParams,
  describirConsulta,
  filtrarInmuebles,
  filtrosActivos,
  precioAplicado,
  quitarFiltro,
  type ClaveFiltro,
  type EstadoConsulta,
  type FiltrosConsulta,
  type IdCaso,
} from '../utils/consultas';
import { normalizar } from '../utils/texto';
import { ORDEN_POR_DEFECTO, TAMANOS_PAGINA, ordenarInmuebles, type CampoOrden, type Orden, type TamanoPagina } from './catalogo.store';
import { InmueblesStore, VisitasStore } from './stores';

export interface OpcionConteo {
  readonly valor: string;
  readonly n: number;
}

const porTexto = (a: string, b: string) => a.localeCompare(b, 'es', { sensitivity: 'base' });

/** Cuenta inmuebles por un campo de texto → opciones de un <select> con su número de resultados. */
function conteo(lista: readonly Inmueble[], campo: (i: Inmueble) => string): OpcionConteo[] {
  const mapa = new Map<string, number>();
  for (const i of lista) mapa.set(campo(i), (mapa.get(campo(i)) ?? 0) + 1);
  return [...mapa.entries()].map(([valor, n]) => ({ valor, n })).sort((a, b) => porTexto(a.valor, b.valor));
}

/** Casos 4–6 no son búsquedas de inmuebles: ocupan el lugar de los resultados. */
export const CASOS_SIN_RESULTADOS: readonly IdCaso[] = [4, 5, 6];

/**
 * Estado de Consultas avanzadas (RF-07): filtros combinables, orden, paginación,
 * caso de demostración activo e inmueble elegido en los casos 4/5.
 *
 * IMPORTANTE — la lista original nunca se modifica: `resultados` es un `computed()` que
 * lee la lista de solo lectura del InmueblesStore, la filtra con `filtrarInmuebles`
 * (Array.filter → array NUEVO) y ordena otra copia con `ordenarInmuebles` ([...lista].sort).
 * Cualquier alta/edición/baja en el store recalcula los resultados al instante.
 */
@Injectable({ providedIn: 'root' })
export class ConsultasStore {
  private readonly inmuebles = inject(InmueblesStore);
  private readonly visitas = inject(VisitasStore);
  private readonly preferencias = inject(PreferenciasService);

  private readonly _filtros = signal<FiltrosConsulta>(FILTROS_VACIOS);
  private readonly _orden = signal<Orden>(ORDEN_POR_DEFECTO);
  private readonly _pagina = signal(1);
  private readonly _caso = signal<IdCaso | null>(null);
  private readonly _inmuebleCaso = signal<string | null>(null);

  readonly filtros = this._filtros.asReadonly();
  readonly orden = this._orden.asReadonly();
  readonly caso = this._caso.asReadonly();
  readonly inmuebleCaso = this._inmuebleCaso.asReadonly();

  // ── Vista y paginación (preferencias compartidas con el catálogo) ──
  readonly vista = computed<VistaCatalogo>(() => (this.preferencias.prefs().vistaCatalogo === 'tabla' ? 'tabla' : 'tarjetas'));
  readonly tamanoPagina = computed<TamanoPagina>(() => {
    const t = this.preferencias.prefs().tamanoPagina;
    return TAMANOS_PAGINA.includes(t) ? t : 12;
  });

  // ── Opciones dependientes: al elegir ciudad sólo se ofrecen sus cantones; con ciudad/cantón, sus zonas ──
  readonly ciudades = computed(() => conteo(this.inmuebles.items(), (i) => i.ciudad));
  readonly cantones = computed(() => {
    const { ciudad } = this._filtros();
    return conteo(this.inmuebles.items().filter((i) => !ciudad || i.ciudad === ciudad), (i) => i.canton);
  });
  readonly zonas = computed(() => {
    const { ciudad, canton } = this._filtros();
    return conteo(
      this.inmuebles.items().filter((i) => (!ciudad || i.ciudad === ciudad) && (!canton || i.canton === canton)),
      (i) => i.zona,
    );
  });
  readonly ciudadesConVillas = computed(() => conteo(this.inmuebles.items().filter((i) => i.tipo === 'villa'), (i) => i.ciudad));

  // ── Resultados (sobre COPIAS; la lista del store no se toca) ──
  readonly resultados = computed(() => ordenarInmuebles(filtrarInmuebles(this.inmuebles.items(), this._filtros()), this._orden()));
  readonly total = computed(() => this.resultados().length);
  readonly totalInmuebles = computed(() => this.inmuebles.total());
  readonly totalPaginas = computed(() => Math.max(1, Math.ceil(this.total() / this.tamanoPagina())));
  readonly pagina = computed(() => Math.min(this._pagina(), this.totalPaginas()));
  readonly visibles = computed(() => {
    const inicio = (this.pagina() - 1) * this.tamanoPagina();
    return this.resultados().slice(inicio, inicio + this.tamanoPagina());
  });
  readonly rango = computed(() => {
    const desde = this.total() ? (this.pagina() - 1) * this.tamanoPagina() + 1 : 0;
    return { desde, hasta: Math.min(desde + this.tamanoPagina() - 1, this.total()) };
  });

  readonly activos = computed(() => filtrosActivos(this._filtros()));
  readonly hayFiltros = computed(() => this.activos().length > 0);
  readonly precioAplicado = computed(() => precioAplicado(this._filtros()));
  readonly descripcion = computed(() => describirConsulta(this._filtros(), this._orden()));
  readonly precioInvalido = computed(() => {
    const f = this._filtros();
    return f.precioMin !== null && f.precioMax !== null && f.precioMin > f.precioMax;
  });
  readonly superficieInvalida = computed(() => {
    const f = this._filtros();
    return f.supMin !== null && f.supMax !== null && f.supMin > f.supMax;
  });
  readonly muestraResultados = computed(() => !CASOS_SIN_RESULTADOS.includes(this._caso() as IdCaso));

  /** Estado serializado para la URL. */
  readonly params = computed(() =>
    aParams({ filtros: this._filtros(), orden: this._orden(), caso: this._caso(), inmueble: this._inmuebleCaso() }),
  );

  // ── Cambios de filtros ──
  /**
   * Aplica cambios manteniendo la coherencia entre filtros dependientes:
   * cantón/zona que ya no pertenecen a la ciudad se limpian; los filtros de villa
   * se descartan si el tipo deja de ser villa; la modalidad fija a qué precio se aplica el rango.
   */
  fijar(cambios: Partial<FiltrosConsulta>): void {
    let f: FiltrosConsulta = { ...this._filtros(), ...cambios };
    const items = this.inmuebles.items();
    if ('ciudad' in cambios && f.ciudad && f.canton && !items.some((i) => i.ciudad === f.ciudad && i.canton === f.canton)) f = { ...f, canton: '' };
    if (
      ('ciudad' in cambios || 'canton' in cambios) &&
      f.zona &&
      !items.some((i) => i.zona === f.zona && (!f.ciudad || i.ciudad === f.ciudad) && (!f.canton || i.canton === f.canton))
    ) {
      f = { ...f, zona: '' };
    }
    if ('tipo' in cambios && f.tipo !== 'villa') f = { ...f, habMin: null, equipamiento: [] };
    if ((f.habMin !== null || f.equipamiento.length) && !f.tipo) f = { ...f, tipo: 'villa' };
    if (f.modalidad === 'venta' || f.modalidad === 'alquiler') f = { ...f, precioDe: f.modalidad };
    this._filtros.set(f);
    this._pagina.set(1);
    // Tocar los filtros de inmuebles cierra un caso que no muestra resultados (4–6).
    if (CASOS_SIN_RESULTADOS.includes(this._caso() as IdCaso)) this._caso.set(null);
  }

  alternarEquipamiento(e: EquipamientoVilla): void {
    const actual = this._filtros().equipamiento;
    this.fijar({ equipamiento: actual.includes(e) ? actual.filter((x) => x !== e) : [...actual, e] });
  }

  quitar(clave: ClaveFiltro): void {
    this._filtros.set(quitarFiltro(this._filtros(), clave));
    this._pagina.set(1);
  }

  limpiar(): void {
    this._filtros.set(FILTROS_VACIOS);
    this._orden.set(ORDEN_POR_DEFECTO);
    this._pagina.set(1);
    this._caso.set(null);
  }

  // ── Orden, página, vista ──
  ordenar(orden: Orden): void {
    this._orden.set(orden);
    this._pagina.set(1);
  }
  alternarOrden(campo: CampoOrden): void {
    const o = this._orden();
    this.ordenar({ campo, dir: o.campo === campo && o.dir === 'asc' ? 'desc' : 'asc' });
  }
  irAPagina(n: number): void {
    this._pagina.set(Math.min(Math.max(1, Math.trunc(n) || 1), this.totalPaginas()));
  }
  cambiarTamanoPagina(t: number): void {
    const tam = TAMANOS_PAGINA.find((x) => x === t);
    if (!tam) return;
    this.preferencias.actualizar({ tamanoPagina: tam });
    this._pagina.set(1);
  }
  cambiarVista(v: VistaCatalogo): void {
    this.preferencias.actualizar({ vistaCatalogo: v });
  }

  // ── Estado completo (URL y filtros guardados) ──
  establecer(e: Partial<EstadoConsulta>): void {
    if (e.filtros) this._filtros.set(e.filtros);
    if (e.orden) this._orden.set(e.orden);
    if (e.caso !== undefined) this._caso.set(e.caso);
    if (e.inmueble !== undefined) this._inmuebleCaso.set(e.inmueble);
    this._pagina.set(1);
  }

  desdeParams(p: Readonly<Record<string, string | undefined>>): void {
    this.establecer(desdeParams(p));
  }

  // ── Casos de demostración ──
  /** Precarga los filtros del caso (y, en los casos 4 y 5, un inmueble de ejemplo). */
  aplicarCaso(id: IdCaso): void {
    const items = this.inmuebles.items();
    const ciudad = (nombre: string) => this.ciudades().find((c) => normalizar(c.valor) === normalizar(nombre))?.valor ?? this.ciudades()[0]?.valor ?? '';
    switch (id) {
      case 1:
        this.establecer({
          filtros: { ...FILTROS_VACIOS, ciudad: ciudad('Machala'), tipo: 'casa', modalidad: 'venta', precioDe: 'venta', estado: 'disponible', precioMin: 60000, precioMax: 180000 },
          orden: { campo: 'venta', dir: 'asc' },
        });
        break;
      case 2: {
        const conVillas = [...this.ciudadesConVillas()].sort((a, b) => b.n - a.n)[0]?.valor ?? '';
        this.establecer({
          filtros: { ...FILTROS_VACIOS, ciudad: conVillas, tipo: 'villa', supMin: 200, equipamiento: ['seguridad_24h', 'jardin'] },
          orden: { campo: 'superficie', dir: 'desc' },
        });
        break;
      }
      case 3:
        this.establecer({
          filtros: { ...FILTROS_VACIOS, modalidad: 'alquiler', precioDe: 'alquiler', estado: 'disponible' },
          orden: { campo: 'alquiler', dir: 'asc' },
        });
        break;
      case 4: {
        // Ejemplo: el inmueble con más visitas
        const porInmueble = new Map<string, number>();
        for (const v of this.visitas.items()) porInmueble.set(v.inmuebleId, (porInmueble.get(v.inmuebleId) ?? 0) + 1);
        const elegido = items.filter((i) => porInmueble.has(i._id)).sort((a, b) => porInmueble.get(b._id)! - porInmueble.get(a._id)!)[0];
        this._inmuebleCaso.set(elegido?._id ?? null);
        break;
      }
      case 5: {
        // Ejemplo: un inmueble cuyas llaves están en una oficina distinta de la responsable
        const elegido = items.find((i) => i.oficinaLlavesId && i.oficinaLlavesId !== i.oficinaResponsableId && !ESTADOS_SIN_VISITAS.includes(i.estado)) ?? items[0];
        this._inmuebleCaso.set(elegido?._id ?? null);
        break;
      }
    }
    this._caso.set(id);
    this._pagina.set(1);
  }

  elegirInmuebleCaso(id: string | null): void {
    this._inmuebleCaso.set(id);
  }

  cerrarCaso(): void {
    this._caso.set(null);
  }
}

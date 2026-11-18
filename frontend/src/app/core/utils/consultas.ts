/**
 * Consultas avanzadas (RF-07): modelo de filtros y funciones PURAS.
 *
 * Ninguna función de este archivo modifica la lista que recibe: `filtrarInmuebles`
 * usa `Array.prototype.filter`, que devuelve un array NUEVO, y el orden se aplica
 * después sobre otra copia (`ordenarInmuebles`). La lista del store queda intacta.
 */
import {
  EQUIPAMIENTO_VILLA,
  ESTADOS_INMUEBLE,
  ETIQUETA_EQUIPAMIENTO,
  ETIQUETA_ESTADO,
  ETIQUETA_MODALIDAD,
  ETIQUETA_TIPO,
  MODALIDADES,
  TIPOS_INMUEBLE,
  type EquipamientoVilla,
  type EstadoInmueble,
  type Inmueble,
  type Modalidad,
  type TipoInmueble,
} from '../models';
import { OPCIONES_ORDEN, ORDEN_POR_DEFECTO, claveOrden, type Orden } from '../state/catalogo.store';

export type PrecioDe = 'venta' | 'alquiler';

export interface FiltrosConsulta {
  readonly ciudad: string;
  readonly canton: string;
  readonly zona: string;
  readonly tipo: TipoInmueble | '';
  /** venta → venta + ambas; alquiler → alquiler + ambas; ambas → sólo ambas. */
  readonly modalidad: Modalidad | '';
  /** A qué precio se aplica el rango cuando la modalidad no lo determina (vacía o «ambas»). */
  readonly precioDe: PrecioDe;
  readonly precioMin: number | null;
  readonly precioMax: number | null;
  readonly supMin: number | null;
  readonly supMax: number | null;
  /** Disponibilidad (estado del inmueble). */
  readonly estado: EstadoInmueble | '';
  /** Sólo villas: habitaciones mínimas. */
  readonly habMin: number | null;
  /** Sólo villas: equipamiento requerido (TODOS deben cumplirse). */
  readonly equipamiento: readonly EquipamientoVilla[];
}

export const FILTROS_VACIOS: FiltrosConsulta = {
  ciudad: '',
  canton: '',
  zona: '',
  tipo: '',
  modalidad: '',
  precioDe: 'venta',
  precioMin: null,
  precioMax: null,
  supMin: null,
  supMax: null,
  estado: '',
  habMin: null,
  equipamiento: [],
};

/** Precio sobre el que actúa el rango: lo fija la modalidad si es venta/alquiler; si no, `precioDe`. */
export function precioAplicado(f: FiltrosConsulta): PrecioDe {
  return f.modalidad === 'venta' || f.modalidad === 'alquiler' ? f.modalidad : f.precioDe;
}

/** Precio del inmueble para la operación indicada (null si no se ofrece en esa operación). */
export function precioDe(i: Inmueble, de: PrecioDe): number | null {
  if (de === 'venta') return i.modalidad !== 'alquiler' ? (i.precio.venta ?? null) : null;
  return i.modalidad !== 'venta' ? (i.precio.alquilerMensual ?? null) : null;
}

const coincide = (modalidad: Modalidad, filtro: Modalidad | '') =>
  !filtro || modalidad === filtro || (filtro !== 'ambas' && modalidad === 'ambas');

/** ¿Hay algún filtro de villa activo? (implica tipo = villa). */
const filtrosDeVilla = (f: FiltrosConsulta) => f.habMin !== null || f.equipamiento.length > 0;

/**
 * Aplica TODOS los filtros combinados (AND). Devuelve un array NUEVO: la lista original no se modifica.
 */
export function filtrarInmuebles(lista: readonly Inmueble[], f: FiltrosConsulta): Inmueble[] {
  const de = precioAplicado(f);
  const hayPrecio = f.precioMin !== null || f.precioMax !== null;
  return lista.filter((i) => {
    if (f.ciudad && i.ciudad !== f.ciudad) return false;
    if (f.canton && i.canton !== f.canton) return false;
    if (f.zona && i.zona !== f.zona) return false;
    if (f.tipo && i.tipo !== f.tipo) return false;
    if (!coincide(i.modalidad, f.modalidad)) return false;
    if (f.estado && i.estado !== f.estado) return false;
    if (f.supMin !== null && i.superficie < f.supMin) return false;
    if (f.supMax !== null && i.superficie > f.supMax) return false;
    if (hayPrecio) {
      const p = precioDe(i, de);
      if (p === null) return false; // no se ofrece en esa operación
      if (f.precioMin !== null && p < f.precioMin) return false;
      if (f.precioMax !== null && p > f.precioMax) return false;
    }
    if (filtrosDeVilla(f)) {
      if (i.tipo !== 'villa') return false;
      if (f.habMin !== null && i.habitaciones < f.habMin) return false;
      if (!f.equipamiento.every((e) => i.equipamiento.includes(e))) return false;
    }
    return true;
  });
}

// ── Chips de filtros activos ──
const usd = new Intl.NumberFormat('es-EC', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
export const formatoUsd = (n: number) => usd.format(n);
const m2 = (n: number) => `${new Intl.NumberFormat('es-EC').format(n)} m²`;

function rango(min: number | null, max: number | null, fmt: (n: number) => string): string {
  if (min !== null && max !== null) return `${fmt(min)} – ${fmt(max)}`;
  return min !== null ? `desde ${fmt(min)}` : `hasta ${fmt(max!)}`;
}

/** Clave de un filtro activo (para quitarlo); el equipamiento va de uno en uno. */
export type ClaveFiltro =
  | 'ciudad'
  | 'canton'
  | 'zona'
  | 'tipo'
  | 'modalidad'
  | 'precio'
  | 'superficie'
  | 'estado'
  | 'habMin'
  | `equip:${EquipamientoVilla}`;

export interface FiltroActivo {
  readonly clave: ClaveFiltro;
  readonly etiqueta: string;
  readonly valor: string;
}

export function filtrosActivos(f: FiltrosConsulta): FiltroActivo[] {
  const chips: FiltroActivo[] = [];
  if (f.ciudad) chips.push({ clave: 'ciudad', etiqueta: 'Ciudad', valor: f.ciudad });
  if (f.canton) chips.push({ clave: 'canton', etiqueta: 'Cantón', valor: f.canton });
  if (f.zona) chips.push({ clave: 'zona', etiqueta: 'Zona', valor: f.zona });
  if (f.tipo) chips.push({ clave: 'tipo', etiqueta: 'Tipo', valor: ETIQUETA_TIPO[f.tipo] });
  if (f.modalidad) chips.push({ clave: 'modalidad', etiqueta: 'Modalidad', valor: ETIQUETA_MODALIDAD[f.modalidad] });
  if (f.precioMin !== null || f.precioMax !== null) {
    chips.push({ clave: 'precio', etiqueta: precioAplicado(f) === 'venta' ? 'Precio de venta' : 'Canon mensual', valor: rango(f.precioMin, f.precioMax, formatoUsd) });
  }
  if (f.supMin !== null || f.supMax !== null) chips.push({ clave: 'superficie', etiqueta: 'Superficie', valor: rango(f.supMin, f.supMax, m2) });
  if (f.estado) chips.push({ clave: 'estado', etiqueta: 'Disponibilidad', valor: ETIQUETA_ESTADO[f.estado] });
  if (f.habMin !== null) chips.push({ clave: 'habMin', etiqueta: 'Habitaciones', valor: `${f.habMin} o más` });
  for (const e of f.equipamiento) chips.push({ clave: `equip:${e}`, etiqueta: 'Equipamiento', valor: ETIQUETA_EQUIPAMIENTO[e] });
  return chips;
}

/** Quita un filtro (devuelve un objeto NUEVO). */
export function quitarFiltro(f: FiltrosConsulta, clave: ClaveFiltro): FiltrosConsulta {
  if (clave.startsWith('equip:')) {
    const e = clave.slice(6) as EquipamientoVilla;
    return { ...f, equipamiento: f.equipamiento.filter((x) => x !== e) };
  }
  switch (clave) {
    case 'precio':
      return { ...f, precioMin: null, precioMax: null };
    case 'superficie':
      return { ...f, supMin: null, supMax: null };
    case 'tipo':
      // Los filtros de villa sólo tienen sentido con tipo = villa
      return { ...f, tipo: '', habMin: null, equipamiento: [] };
    case 'habMin':
      return { ...f, habMin: null };
    default:
      return { ...f, [clave]: '' };
  }
}

// ── Descripción en una frase (recuadro de los casos de demostración) ──
const PLURAL_TIPO: Record<TipoInmueble, string> = {
  casa: 'Casas',
  departamento: 'Departamentos',
  villa: 'Villas',
  local: 'Locales comerciales',
  oficina: 'Oficinas',
};

export function describirConsulta(f: FiltrosConsulta, orden: Orden): string {
  const partes: string[] = [f.tipo ? PLURAL_TIPO[f.tipo] : 'Inmuebles'];
  if (f.estado) partes.push(ETIQUETA_ESTADO[f.estado].toLowerCase() + 's');
  if (f.modalidad === 'venta') partes.push('en venta (incluye «venta y alquiler»)');
  else if (f.modalidad === 'alquiler') partes.push('en alquiler (incluye «venta y alquiler»)');
  else if (f.modalidad === 'ambas') partes.push('en venta y alquiler');
  const lugar = [f.zona, f.canton && f.canton !== f.ciudad ? `cantón ${f.canton}` : '', f.ciudad].filter(Boolean).join(', ');
  if (lugar) partes.push(`en ${lugar}`);
  if (f.precioMin !== null || f.precioMax !== null) {
    partes.push(`${precioAplicado(f) === 'venta' ? 'precio de venta' : 'canon mensual'} ${rango(f.precioMin, f.precioMax, formatoUsd)}`);
  }
  if (f.supMin !== null || f.supMax !== null) partes.push(`superficie ${rango(f.supMin, f.supMax, m2)}`);
  if (f.habMin !== null) partes.push(`al menos ${f.habMin} habitaciones`);
  if (f.equipamiento.length) partes.push(`con ${f.equipamiento.map((e) => ETIQUETA_EQUIPAMIENTO[e].toLowerCase()).join(' y ')} (todos)`);
  const textoOrden = OPCIONES_ORDEN.find((o) => claveOrden(o.orden) === claveOrden(orden))?.texto ?? '';
  return `${partes.join(' · ')}; ordenados por ${textoOrden.charAt(0).toLowerCase()}${textoOrden.slice(1)}.`;
}

// ── URL (query params) ⇄ estado ──
export type IdCaso = 1 | 2 | 3 | 4 | 5 | 6;
export const ID_CASOS: readonly IdCaso[] = [1, 2, 3, 4, 5, 6];

export interface EstadoConsulta {
  filtros: FiltrosConsulta;
  orden: Orden;
  caso: IdCaso | null;
  /** Inmueble elegido en los casos 4 y 5. */
  inmueble: string | null;
}

const num = (v: string | null | undefined): number | null => {
  if (v === null || v === undefined || v.trim() === '') return null;
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? n : null;
};
const deLista = <T extends string>(lista: readonly T[], v: string | null | undefined): T | '' => (lista.includes(v as T) ? (v as T) : '');

/** Lee y SANEA el estado desde query params (o desde un filtro guardado): valores desconocidos se descartan. */
export function desdeParams(p: Readonly<Record<string, string | undefined>>): EstadoConsulta {
  const orden = OPCIONES_ORDEN.find((o) => claveOrden(o.orden) === p['orden'])?.orden ?? ORDEN_POR_DEFECTO;
  const caso = Number(p['caso']);
  const tipo = deLista(TIPOS_INMUEBLE, p['tipo']);
  const equip = (p['equip'] ?? '')
    .split(',')
    .filter((e): e is EquipamientoVilla => (EQUIPAMIENTO_VILLA as readonly string[]).includes(e));
  const filtros: FiltrosConsulta = {
    ciudad: p['ciudad']?.trim() ?? '',
    canton: p['canton']?.trim() ?? '',
    zona: p['zona']?.trim() ?? '',
    tipo,
    modalidad: deLista(MODALIDADES, p['modalidad']),
    precioDe: p['precioDe'] === 'alquiler' ? 'alquiler' : 'venta',
    precioMin: num(p['pmin']),
    precioMax: num(p['pmax']),
    supMin: num(p['smin']),
    supMax: num(p['smax']),
    estado: deLista(ESTADOS_INMUEBLE, p['estado']),
    habMin: tipo === 'villa' || !tipo ? num(p['hab']) : null,
    equipamiento: tipo === 'villa' || !tipo ? [...new Set(equip)] : [],
  };
  return {
    filtros,
    orden,
    caso: ID_CASOS.includes(caso as IdCaso) ? (caso as IdCaso) : null,
    inmueble: /^[a-f0-9]{24}$/i.test(p['inm'] ?? '') ? p['inm']! : null,
  };
}

/** Estado → query params (sólo lo que difiere de los valores por defecto). */
export function aParams(e: EstadoConsulta): Record<string, string> {
  const f = e.filtros;
  const p: Record<string, string> = {};
  const poner = (k: string, v: string | number | null) => {
    if (v !== null && v !== '') p[k] = String(v);
  };
  poner('ciudad', f.ciudad);
  poner('canton', f.canton);
  poner('zona', f.zona);
  poner('tipo', f.tipo);
  poner('modalidad', f.modalidad);
  poner('pmin', f.precioMin);
  poner('pmax', f.precioMax);
  if ((f.precioMin !== null || f.precioMax !== null) && f.modalidad !== 'venta' && f.modalidad !== 'alquiler' && f.precioDe === 'alquiler') p['precioDe'] = 'alquiler';
  poner('smin', f.supMin);
  poner('smax', f.supMax);
  poner('estado', f.estado);
  poner('hab', f.habMin);
  if (f.equipamiento.length) p['equip'] = f.equipamiento.join(',');
  if (claveOrden(e.orden) !== claveOrden(ORDEN_POR_DEFECTO)) p['orden'] = claveOrden(e.orden);
  poner('caso', e.caso);
  if (e.caso === 4 || e.caso === 5) poner('inm', e.inmueble);
  return p;
}

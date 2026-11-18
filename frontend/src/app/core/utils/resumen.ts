/**
 * Resumen de inmuebles (RF-09): filas planas, totales y subtotales por grupo.
 * Funciones puras: no modifican la lista recibida.
 */
import { ETIQUETA_ESTADO, ETIQUETA_MODALIDAD, ETIQUETA_TIPO, type EstadoInmueble, type Inmueble, type Modalidad, type Oficina, type TipoInmueble } from '../models';
import { precioDe } from './consultas';

export type Agrupacion = 'ninguna' | 'ciudad' | 'tipo';

/** Fila del resumen: lo que se ve en la tabla y lo que se exporta. */
export interface FilaResumen {
  readonly id: string;
  readonly referencia: string;
  readonly tipo: TipoInmueble;
  readonly tipoTexto: string;
  readonly ciudad: string;
  readonly canton: string;
  readonly zona: string;
  readonly modalidad: Modalidad;
  readonly modalidadTexto: string;
  /** Sólo si se vende (venta/ambas). */
  readonly precioVenta: number | null;
  /** Sólo si se alquila (alquiler/ambas). */
  readonly canon: number | null;
  readonly superficie: number;
  readonly estado: EstadoInmueble;
  readonly estadoTexto: string;
  readonly oficina: string;
  readonly oficinaLlaves: string;
}

export interface Totales {
  readonly cantidad: number;
  readonly sumaVenta: number;
  /** Promedio sobre los que tienen precio de venta (null si ninguno). */
  readonly promedioVenta: number | null;
  readonly conVenta: number;
  readonly promedioCanon: number | null;
  readonly conCanon: number;
  readonly superficieTotal: number;
}

export interface GrupoResumen {
  readonly clave: string;
  readonly filas: readonly FilaResumen[];
  readonly totales: Totales;
}

export function filasResumen(lista: readonly Inmueble[], oficinas: ReadonlyMap<string, Oficina>): FilaResumen[] {
  const nombreOficina = (id: string | null | undefined) => {
    const o = id ? oficinas.get(id) : undefined;
    return o ? `${o.codigo} · ${o.nombre}` : '—';
  };
  return lista.map((i) => ({
    id: i._id,
    referencia: i.referencia,
    tipo: i.tipo,
    tipoTexto: ETIQUETA_TIPO[i.tipo],
    ciudad: i.ciudad,
    canton: i.canton,
    zona: i.zona,
    modalidad: i.modalidad,
    modalidadTexto: ETIQUETA_MODALIDAD[i.modalidad],
    precioVenta: precioDe(i, 'venta'),
    canon: precioDe(i, 'alquiler'),
    superficie: i.superficie,
    estado: i.estado,
    estadoTexto: ETIQUETA_ESTADO[i.estado],
    oficina: nombreOficina(i.oficinaResponsableId),
    oficinaLlaves: nombreOficina(i.oficinaLlavesId || i.oficinaResponsableId),
  }));
}

const promedio = (valores: number[]) => (valores.length ? valores.reduce((a, b) => a + b, 0) / valores.length : null);

export function totalesDe(filas: readonly FilaResumen[]): Totales {
  const ventas = filas.map((f) => f.precioVenta).filter((v): v is number => v !== null);
  const canones = filas.map((f) => f.canon).filter((v): v is number => v !== null);
  return {
    cantidad: filas.length,
    sumaVenta: ventas.reduce((a, b) => a + b, 0),
    promedioVenta: promedio(ventas),
    conVenta: ventas.length,
    promedioCanon: promedio(canones),
    conCanon: canones.length,
    superficieTotal: filas.reduce((a, f) => a + f.superficie, 0),
  };
}

/** Agrupa por ciudad o por tipo (grupos ordenados alfabéticamente; dentro, se respeta el orden recibido). */
export function agrupar(filas: readonly FilaResumen[], por: Exclude<Agrupacion, 'ninguna'>): GrupoResumen[] {
  const mapa = new Map<string, FilaResumen[]>();
  for (const f of filas) {
    const clave = por === 'ciudad' ? f.ciudad : f.tipoTexto;
    mapa.set(clave, [...(mapa.get(clave) ?? []), f]);
  }
  return [...mapa.entries()]
    .sort(([a], [b]) => a.localeCompare(b, 'es', { sensitivity: 'base' }))
    .map(([clave, grupo]) => ({ clave, filas: grupo, totales: totalesDe(grupo) }));
}

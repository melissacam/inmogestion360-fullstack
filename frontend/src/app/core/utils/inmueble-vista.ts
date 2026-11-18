import {
  ESTADOS_SIN_VISITAS,
  ETIQUETA_ACONDICIONAMIENTO,
  ETIQUETA_EQUIPAMIENTO,
  type Imagen,
  type Inmueble,
} from '../models';

/**
 * Presentación de un inmueble para catálogo, detalle y ficha: transforma la unión
 * discriminada por `tipo` en filas listas para pintar. Sin estado ni efectos.
 */
export interface Caracteristica {
  readonly etiqueta: string;
  readonly valor: string;
}

const usd = new Intl.NumberFormat('es-EC', { style: 'currency', currency: 'USD', maximumFractionDigits: 2 });
const m2 = (n: number) => `${n.toLocaleString('es-EC')} m²`;
const siNo = (b: boolean) => (b ? 'Sí' : 'No');
const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;

/** Características particulares de cada subclase (casa, departamento, villa, local, oficina). */
export function caracteristicasDe(i: Inmueble): Caracteristica[] {
  switch (i.tipo) {
    case 'casa':
      return [
        { etiqueta: 'Habitaciones', valor: `${i.habitaciones}` },
        { etiqueta: 'Baños', valor: `${i.banos}` },
        { etiqueta: 'Plantas', valor: `${i.plantas}` },
        { etiqueta: 'Garaje', valor: siNo(i.garaje) },
        { etiqueta: 'Patio', valor: siNo(i.patio) },
      ];
    case 'departamento':
      return [
        { etiqueta: 'Piso', valor: i.piso === 0 ? 'Planta baja' : `${i.piso}` },
        { etiqueta: 'Habitaciones', valor: `${i.habitaciones}` },
        { etiqueta: 'Baños', valor: `${i.banos}` },
        { etiqueta: 'Ascensor', valor: siNo(i.ascensor) },
        { etiqueta: 'Alícuota', valor: i.alicuota ? `${usd.format(i.alicuota)}/mes` : 'Sin alícuota' },
      ];
    case 'villa':
      return [
        { etiqueta: 'Urbanización', valor: i.urbanizacion },
        { etiqueta: 'Superficie de parcela', valor: m2(i.superficieParcela) },
        { etiqueta: 'Habitaciones', valor: `${i.habitaciones}` },
        { etiqueta: 'Baños', valor: `${i.banos}` },
        { etiqueta: 'Cocinas', valor: `${i.cocinas}` },
      ];
    case 'local':
      return [
        { etiqueta: 'Accesos', valor: `${i.numeroAccesos}` },
        { etiqueta: 'Acondicionamiento', valor: ETIQUETA_ACONDICIONAMIENTO[i.acondicionamiento] },
        { etiqueta: 'Vitrina', valor: siNo(i.vitrina) },
        { etiqueta: 'Baños', valor: `${i.banos}` },
      ];
    case 'oficina':
      return [
        { etiqueta: 'Puestos de trabajo', valor: `${i.puestosTrabajo}` },
        { etiqueta: 'Salas de reunión', valor: `${i.salasReunion}` },
        { etiqueta: 'Parqueaderos', valor: `${i.parqueaderos}` },
        { etiqueta: 'Amoblada', valor: siNo(i.amoblada) },
      ];
  }
}

/** Equipamiento (sólo villas) con etiquetas legibles. */
export function equipamientoDe(i: Inmueble): string[] {
  return i.tipo === 'villa' ? i.equipamiento.map((e) => ETIQUETA_EQUIPAMIENTO[e]) : [];
}

/** Resumen de una línea para las tarjetas ("4 hab. · 3 baños"). */
export function resumenCorto(i: Inmueble): string {
  switch (i.tipo) {
    case 'casa':
    case 'departamento':
    case 'villa':
      return `${plural(i.habitaciones, 'hab.', 'hab.')} · ${plural(i.banos, 'baño', 'baños')}`;
    case 'local':
      return `${plural(i.numeroAccesos, 'acceso', 'accesos')} · ${ETIQUETA_ACONDICIONAMIENTO[i.acondicionamiento].toLowerCase()}`;
    case 'oficina':
      return `${plural(i.puestosTrabajo, 'puesto', 'puestos')} · ${plural(i.salasReunion, 'sala', 'salas')}`;
  }
}

/**
 * Imágenes del visor: la principal primero y luego la galería por `orden`,
 * sin repetir URLs (si la principal también figura en la galería).
 */
export function imagenesDe(i: Inmueble): Imagen[] {
  const vistas = new Set<string>();
  const todas: Imagen[] = [];
  const principal = { url: i.imagenPrincipal, descripcion: 'Imagen principal', orden: -1 };
  for (const img of [principal, ...[...i.galeria].sort((a, b) => a.orden - b.orden)]) {
    if (!img.url || vistas.has(img.url)) continue;
    vistas.add(img.url);
    todas.push(img);
  }
  return todas;
}

/** Regla 4: no se programan visitas a inmuebles vendidos o inactivos. */
export function admiteVisitas(i: Inmueble): boolean {
  return !ESTADOS_SIN_VISITAS.includes(i.estado);
}

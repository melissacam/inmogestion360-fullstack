import { z } from 'zod';
import {
  ACONDICIONAMIENTOS,
  EQUIPAMIENTO_VILLA,
  ESTADOS_INMUEBLE,
  MODALIDADES,
  PATRONES,
  TIPOS_INMUEBLE,
} from '../models/constants.js';
import { listaQuery, numeroQuery, objectId, textoRequerido, urlImagen } from './common.schema.js';

const positivo = (campo: string) => z.number(`${campo} debe ser un número`).positive(`${campo} debe ser mayor que 0`);
const entero = (campo: string, min: number) =>
  z.number(`${campo} debe ser un número`).int(`${campo} debe ser un número entero`).min(min, `${campo}: mínimo ${min}`);

export const referencia = z
  .string('La referencia es obligatoria')
  .trim()
  .toUpperCase()
  .regex(PATRONES.referencia, 'La referencia debe tener el formato INM-XXX-000 (ej. INM-MCH-001)');

export const precioSchema = z.object({
  venta: positivo('El precio de venta').nullish(),
  alquilerMensual: positivo('El canon de alquiler').nullish(),
  moneda: z.literal('USD').default('USD'),
});

export const imagenSchema = z.object({
  url: urlImagen,
  descripcion: z.string().trim().max(200).default(''),
  orden: z.number().int().min(0).default(0),
});

/** Atributos comunes a todas las subclases de Inmueble. */
const base = {
  referencia,
  superficie: positivo('La superficie'),
  direccion: textoRequerido('La dirección', 240),
  ciudad: textoRequerido('La ciudad', 80),
  canton: textoRequerido('El cantón', 80),
  zona: textoRequerido('La zona', 120),
  descripcion: z.string().trim().max(2000).default(''),
  estado: z.enum(ESTADOS_INMUEBLE).default('disponible'),
  modalidad: z.enum(MODALIDADES, 'La modalidad debe ser venta, alquiler o ambas'),
  precio: precioSchema,
  imagenPrincipal: urlImagen,
  galeria: z.array(imagenSchema).max(12, 'Máximo 12 imágenes en la galería').default([]),
  propietarioId: objectId,
  oficinaResponsableId: objectId,
  oficinaLlavesId: objectId.nullish().transform((v) => v ?? null),
};

// Regla 3: campos obligatorios según el tipo (una rama por subclase).
const casa = z.object({
  ...base,
  tipo: z.literal('casa'),
  habitaciones: entero('Habitaciones', 1),
  banos: entero('Baños', 1),
  plantas: entero('Plantas', 1),
  garaje: z.boolean().default(false),
  patio: z.boolean().default(false),
});

const departamento = z.object({
  ...base,
  tipo: z.literal('departamento'),
  piso: entero('Piso', 0),
  habitaciones: entero('Habitaciones', 1),
  banos: entero('Baños', 1),
  ascensor: z.boolean().default(false),
  alicuota: z.number('La alícuota debe ser un número').nonnegative('La alícuota no puede ser negativa').default(0),
});

const villa = z.object({
  ...base,
  tipo: z.literal('villa'),
  superficieParcela: positivo('La superficie de la parcela'),
  urbanizacion: textoRequerido('La urbanización', 120),
  habitaciones: entero('Habitaciones', 1),
  banos: entero('Baños', 1),
  cocinas: entero('Cocinas', 1),
  equipamiento: z.array(z.enum(EQUIPAMIENTO_VILLA)).default([]),
});

const local = z.object({
  ...base,
  tipo: z.literal('local'),
  numeroAccesos: entero('Número de accesos', 1),
  acondicionamiento: z.enum(ACONDICIONAMIENTOS, 'Acondicionamiento: sin_acondicionar, parcial o completo'),
  vitrina: z.boolean().default(false),
  banos: entero('Baños', 0),
});

const oficina = z.object({
  ...base,
  tipo: z.literal('oficina'),
  puestosTrabajo: entero('Puestos de trabajo', 1),
  salasReunion: entero('Salas de reunión', 0),
  parqueaderos: entero('Parqueaderos', 0),
  amoblada: z.boolean().default(false),
});

/** Regla 2: precios coherentes con la modalidad. */
function precioCoherente(v: { modalidad: (typeof MODALIDADES)[number]; precio: z.infer<typeof precioSchema> }, ctx: z.RefinementCtx): void {
  const { venta, alquilerMensual } = v.precio;
  const tieneVenta = venta != null;
  const tieneAlquiler = alquilerMensual != null;
  const issue = (campo: 'venta' | 'alquilerMensual', message: string) =>
    ctx.addIssue({ code: 'custom', path: ['precio', campo], message });

  if (v.modalidad !== 'alquiler' && !tieneVenta) issue('venta', `El precio de venta es obligatorio para la modalidad "${v.modalidad}"`);
  if (v.modalidad !== 'venta' && !tieneAlquiler) issue('alquilerMensual', `El canon de alquiler es obligatorio para la modalidad "${v.modalidad}"`);
  if (v.modalidad === 'venta' && tieneAlquiler) issue('alquilerMensual', 'Precio incompatible: un inmueble solo en venta no debe tener canon de alquiler');
  if (v.modalidad === 'alquiler' && tieneVenta) issue('venta', 'Precio incompatible: un inmueble solo en alquiler no debe tener precio de venta');
}

export const inmuebleBodySchema = z
  .discriminatedUnion('tipo', [casa, departamento, villa, local, oficina], {
    error: `El tipo debe ser uno de: ${TIPOS_INMUEBLE.join(', ')}`,
  })
  .superRefine(precioCoherente);
export type InmuebleBody = z.infer<typeof inmuebleBodySchema>;

export const referenciaParamSchema = z.object({ ref: referencia });

export const SORTS_INMUEBLE = [
  'precioVenta', '-precioVenta', 'precioAlquiler', '-precioAlquiler', 'superficie', '-superficie', 'referencia', '-createdAt',
] as const;

export const inmuebleQuerySchema = z.object({
  ciudad: z.string().trim().optional(),
  canton: z.string().trim().optional(),
  zona: z.string().trim().optional(),
  tipo: listaQuery(TIPOS_INMUEBLE),
  modalidad: listaQuery(MODALIDADES),
  estado: listaQuery(ESTADOS_INMUEBLE),
  /** Sobre qué precio aplica el rango: venta, alquiler o cualquiera (por defecto). */
  operacion: z.enum(['venta', 'alquiler']).optional(),
  precioMin: numeroQuery,
  precioMax: numeroQuery,
  supMin: numeroQuery,
  supMax: numeroQuery,
  habitacionesMin: numeroQuery,
  equipamiento: listaQuery(EQUIPAMIENTO_VILLA),
  q: z.string().trim().max(100).optional(),
  sort: z.enum(SORTS_INMUEBLE).optional(),
});
export type InmuebleQuery = z.infer<typeof inmuebleQuerySchema>;

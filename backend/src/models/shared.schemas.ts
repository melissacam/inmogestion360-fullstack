import { Schema, type SchemaOptions } from 'mongoose';

/**
 * Serialización JSON común: incluye virtuals (relaciones pobladas), sin `__v`
 * ni el alias `id` (la API expone siempre `_id`).
 */
const toJSONOptions = {
  virtuals: true,
  versionKey: false,
  transform: (_doc: unknown, ret: Record<string, unknown>) => {
    delete ret.id;
    return ret;
  },
};

export const baseSchemaOptions = {
  timestamps: true,
  toJSON: toJSONOptions,
  toObject: toJSONOptions,
} satisfies SchemaOptions;

/** Value object Precio (composición: vive embebido en Inmueble, sin _id propio). */
export interface IPrecio {
  venta?: number | null;
  alquilerMensual?: number | null;
  moneda: 'USD';
}

export const precioSchema = new Schema<IPrecio>(
  {
    venta: { type: Number, min: [0.01, 'El precio de venta debe ser mayor que 0'] },
    alquilerMensual: { type: Number, min: [0.01, 'El canon de alquiler debe ser mayor que 0'] },
    moneda: { type: String, enum: ['USD'], default: 'USD' },
  },
  { _id: false },
);

/** Value object Imagen (composición: galería embebida en Inmueble). */
export interface IImagen {
  url: string;
  descripcion: string;
  orden: number;
}

export const imagenSchema = new Schema<IImagen>(
  {
    url: { type: String, required: true, trim: true },
    descripcion: { type: String, default: '', trim: true },
    orden: { type: Number, default: 0, min: 0 },
  },
  { _id: false },
);

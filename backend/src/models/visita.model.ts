import { Schema, Types, model, type HydratedDocument } from 'mongoose';
import {
  ACCIONES_HISTORIAL,
  ESTADOS_VISITA,
  ESTADOS_VISITA_ACTIVOS,
  PATRONES,
  type AccionHistorial,
  type EstadoVisita,
  type TipoInmueble,
} from './constants.js';
import { baseSchemaOptions } from './shared.schemas.js';

export interface ICambioVisita {
  fecha: Date;
  accion: AccionHistorial;
  detalle: string;
  anterior?: { fecha?: string; hora?: string; estado?: EstadoVisita } | null;
}

/** Copia mínima del inmueble, guardada cuando éste se elimina (ver regla 7). */
export interface IInmuebleSnapshot {
  referencia: string;
  tipo: TipoInmueble;
  direccion: string;
  ciudad: string;
}

export interface IVisita {
  inmuebleId: Types.ObjectId;
  clienteId: Types.ObjectId;
  fecha: string; // YYYY-MM-DD (hora local de Ecuador)
  hora: string; // HH:mm
  estado: EstadoVisita;
  comentario: string;
  calificacion?: number | null;
  motivoCancelacion?: string;
  historialCambios: ICambioVisita[];
  inmuebleEliminado: boolean;
  inmuebleSnapshot?: IInmuebleSnapshot | null;
  createdAt: Date;
  updatedAt: Date;
}
export type VisitaDoc = HydratedDocument<IVisita>;

const cambioSchema = new Schema<ICambioVisita>(
  {
    fecha: { type: Date, required: true, default: () => new Date() },
    accion: { type: String, required: true, enum: ACCIONES_HISTORIAL },
    detalle: { type: String, default: '' },
    anterior: {
      type: new Schema({ fecha: String, hora: String, estado: { type: String, enum: ESTADOS_VISITA } }, { _id: false }),
      default: null,
    },
  },
  { _id: false },
);

const snapshotSchema = new Schema<IInmuebleSnapshot>(
  { referencia: String, tipo: String, direccion: String, ciudad: String },
  { _id: false },
);

const visitaSchema = new Schema<IVisita>(
  {
    inmuebleId: { type: Schema.Types.ObjectId, ref: 'Inmueble', required: true, index: true },
    clienteId: { type: Schema.Types.ObjectId, ref: 'Cliente', required: true, index: true },
    fecha: { type: String, required: true, match: PATRONES.fecha },
    hora: { type: String, required: true, match: PATRONES.hora },
    estado: { type: String, required: true, enum: ESTADOS_VISITA, default: 'programada', index: true },
    comentario: { type: String, default: '', trim: true },
    calificacion: { type: Number, min: 1, max: 5, default: null },
    motivoCancelacion: { type: String, default: '', trim: true },
    historialCambios: { type: [cambioSchema], default: [] },
    inmuebleEliminado: { type: Boolean, default: false },
    inmuebleSnapshot: { type: snapshotSchema, default: null },
  },
  baseSchemaOptions,
);

/**
 * Regla 5: no puede haber dos visitas ACTIVAS en el mismo inmueble, fecha y hora.
 * El índice es parcial: las canceladas/realizadas no ocupan la franja.
 */
visitaSchema.index(
  { inmuebleId: 1, fecha: 1, hora: 1 },
  {
    unique: true,
    name: 'uniq_visita_activa_inmueble_franja',
    partialFilterExpression: { estado: { $in: [...ESTADOS_VISITA_ACTIVOS] } },
  },
);
visitaSchema.index({ clienteId: 1, fecha: 1, hora: 1 });
visitaSchema.index({ fecha: 1, hora: 1 });

visitaSchema.virtual('inmueble', { ref: 'Inmueble', localField: 'inmuebleId', foreignField: '_id', justOne: true });
visitaSchema.virtual('cliente', { ref: 'Cliente', localField: 'clienteId', foreignField: '_id', justOne: true });

export const VisitaModel = model<IVisita>('Visita', visitaSchema, 'visitas');

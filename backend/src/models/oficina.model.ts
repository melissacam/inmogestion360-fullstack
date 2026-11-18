import { Schema, model, type HydratedDocument } from 'mongoose';
import { PATRONES } from './constants.js';
import { baseSchemaOptions } from './shared.schemas.js';

export interface IOficina {
  codigo: string;
  nombre: string;
  ciudad: string;
  canton: string;
  direccion: string;
  telefono: string;
  email: string;
  responsable: string;
  createdAt: Date;
  updatedAt: Date;
}
export type OficinaDoc = HydratedDocument<IOficina>;

const oficinaSchema = new Schema<IOficina>(
  {
    codigo: { type: String, required: true, unique: true, uppercase: true, trim: true, match: PATRONES.codigoOficina },
    nombre: { type: String, required: true, trim: true },
    ciudad: { type: String, required: true, trim: true, index: true },
    canton: { type: String, required: true, trim: true },
    direccion: { type: String, required: true, trim: true },
    telefono: { type: String, required: true, trim: true, match: PATRONES.telefono },
    email: { type: String, required: true, trim: true, lowercase: true },
    responsable: { type: String, required: true, trim: true },
  },
  baseSchemaOptions,
);

export const OficinaModel = model<IOficina>('Oficina', oficinaSchema, 'oficinas');

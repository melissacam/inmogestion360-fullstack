import { Schema, model, type HydratedDocument } from 'mongoose';
import { PATRONES } from './constants.js';
import { baseSchemaOptions } from './shared.schemas.js';

export interface IPropietario {
  cedula: string;
  nombres: string;
  apellidos: string;
  telefono: string;
  email: string;
  direccion: string;
  createdAt: Date;
  updatedAt: Date;
}
export type PropietarioDoc = HydratedDocument<IPropietario>;

const propietarioSchema = new Schema<IPropietario>(
  {
    cedula: { type: String, required: true, unique: true, trim: true, match: PATRONES.cedula },
    nombres: { type: String, required: true, trim: true },
    apellidos: { type: String, required: true, trim: true },
    telefono: { type: String, required: true, trim: true, match: PATRONES.telefono },
    email: { type: String, required: true, trim: true, lowercase: true },
    direccion: { type: String, required: true, trim: true },
  },
  baseSchemaOptions,
);

export const PropietarioModel = model<IPropietario>('Propietario', propietarioSchema, 'propietarios');

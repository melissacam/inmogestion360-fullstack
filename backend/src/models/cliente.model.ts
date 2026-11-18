import { Schema, model, type HydratedDocument } from 'mongoose';
import { MODALIDADES, PATRONES, TIPOS_INMUEBLE, type Modalidad, type TipoInmueble } from './constants.js';
import { baseSchemaOptions } from './shared.schemas.js';

export interface IPreferencias {
  tipos: TipoInmueble[];
  ciudades: string[];
  modalidad?: Modalidad | null;
  presupuestoMax?: number | null;
  notas?: string;
}

export interface ICliente {
  cedula: string;
  nombres: string;
  apellidos: string;
  telefono: string;
  email: string;
  preferencias?: IPreferencias | null;
  createdAt: Date;
  updatedAt: Date;
}
export type ClienteDoc = HydratedDocument<ICliente>;

const preferenciasSchema = new Schema<IPreferencias>(
  {
    tipos: [{ type: String, enum: TIPOS_INMUEBLE }],
    ciudades: [{ type: String, trim: true }],
    modalidad: { type: String, enum: [...MODALIDADES, null], default: null },
    presupuestoMax: { type: Number, min: 0.01, default: null },
    notas: { type: String, trim: true, default: '' },
  },
  { _id: false },
);

const clienteSchema = new Schema<ICliente>(
  {
    cedula: { type: String, required: true, unique: true, trim: true, match: PATRONES.cedula },
    nombres: { type: String, required: true, trim: true },
    apellidos: { type: String, required: true, trim: true },
    telefono: { type: String, required: true, trim: true, match: PATRONES.telefono },
    email: { type: String, required: true, trim: true, lowercase: true },
    preferencias: { type: preferenciasSchema, default: null },
  },
  baseSchemaOptions,
);

export const ClienteModel = model<ICliente>('Cliente', clienteSchema, 'clientes');

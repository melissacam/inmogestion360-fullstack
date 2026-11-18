import { Schema, Types, model, type HydratedDocument, type Model } from 'mongoose';
import {
  ACONDICIONAMIENTOS,
  EQUIPAMIENTO_VILLA,
  ESTADOS_INMUEBLE,
  MODALIDADES,
  PATRONES,
  TIPOS_INMUEBLE,
  type Acondicionamiento,
  type EquipamientoVilla,
  type EstadoInmueble,
  type Modalidad,
  type TipoInmueble,
} from './constants.js';
import { baseSchemaOptions, imagenSchema, precioSchema, type IImagen, type IPrecio } from './shared.schemas.js';

// ───────────────────────── Clase base ─────────────────────────

export interface IInmueble {
  referencia: string;
  tipo: TipoInmueble;
  superficie: number;
  direccion: string;
  ciudad: string;
  canton: string;
  zona: string;
  descripcion: string;
  estado: EstadoInmueble;
  modalidad: Modalidad;
  precio: IPrecio;
  imagenPrincipal: string;
  galeria: IImagen[];
  propietarioId: Types.ObjectId;
  oficinaResponsableId: Types.ObjectId;
  oficinaLlavesId?: Types.ObjectId | null;
  createdAt: Date;
  updatedAt: Date;
}
export type InmuebleDoc = HydratedDocument<IInmueble>;

const inmuebleSchema = new Schema<IInmueble>(
  {
    referencia: { type: String, required: true, unique: true, uppercase: true, trim: true, match: PATRONES.referencia },
    tipo: { type: String, required: true, enum: TIPOS_INMUEBLE },
    superficie: { type: Number, required: true, min: [0.01, 'La superficie debe ser mayor que 0'] },
    direccion: { type: String, required: true, trim: true },
    ciudad: { type: String, required: true, trim: true },
    canton: { type: String, required: true, trim: true },
    zona: { type: String, required: true, trim: true },
    descripcion: { type: String, default: '', trim: true },
    estado: { type: String, required: true, enum: ESTADOS_INMUEBLE, default: 'disponible' },
    modalidad: { type: String, required: true, enum: MODALIDADES },
    precio: { type: precioSchema, required: true },
    imagenPrincipal: { type: String, required: true, trim: true },
    galeria: { type: [imagenSchema], default: [] },
    propietarioId: { type: Schema.Types.ObjectId, ref: 'Propietario', required: true, index: true },
    oficinaResponsableId: { type: Schema.Types.ObjectId, ref: 'Oficina', required: true, index: true },
    oficinaLlavesId: { type: Schema.Types.ObjectId, ref: 'Oficina', default: null, index: true },
  },
  { ...baseSchemaOptions, discriminatorKey: 'tipo' },
);

// Índices de búsqueda (RF-07)
inmuebleSchema.index({ ciudad: 1 });
inmuebleSchema.index({ tipo: 1 });
inmuebleSchema.index({ modalidad: 1 });
inmuebleSchema.index({ estado: 1 });
inmuebleSchema.index({ estado: 1, modalidad: 1, ciudad: 1 });

// Relaciones pobladas como virtuals: los *Id originales se conservan en la respuesta.
inmuebleSchema.virtual('propietario', { ref: 'Propietario', localField: 'propietarioId', foreignField: '_id', justOne: true });
inmuebleSchema.virtual('oficinaResponsable', { ref: 'Oficina', localField: 'oficinaResponsableId', foreignField: '_id', justOne: true });
inmuebleSchema.virtual('oficinaLlaves', { ref: 'Oficina', localField: 'oficinaLlavesId', foreignField: '_id', justOne: true });

export const InmuebleModel = model<IInmueble>('Inmueble', inmuebleSchema, 'inmuebles');

// ───────────────────── Subclases (discriminators) ─────────────────────

const entero = (min: number, msg: string) => ({
  type: Number,
  required: true,
  min: [min, msg] as [number, string],
  validate: { validator: Number.isInteger, message: 'Debe ser un número entero' },
});

export interface ICasa extends IInmueble {
  tipo: 'casa';
  habitaciones: number;
  banos: number;
  plantas: number;
  garaje: boolean;
  patio: boolean;
}
export const CasaModel = InmuebleModel.discriminator<ICasa>(
  'casa',
  new Schema<ICasa>({
    habitaciones: entero(1, 'Al menos 1 habitación'),
    banos: entero(1, 'Al menos 1 baño'),
    plantas: entero(1, 'Al menos 1 planta'),
    garaje: { type: Boolean, default: false },
    patio: { type: Boolean, default: false },
  }),
);

export interface IDepartamento extends IInmueble {
  tipo: 'departamento';
  piso: number;
  habitaciones: number;
  banos: number;
  ascensor: boolean;
  alicuota: number;
}
export const DepartamentoModel = InmuebleModel.discriminator<IDepartamento>(
  'departamento',
  new Schema<IDepartamento>({
    piso: entero(0, 'El piso no puede ser negativo'),
    habitaciones: entero(1, 'Al menos 1 habitación'),
    banos: entero(1, 'Al menos 1 baño'),
    ascensor: { type: Boolean, default: false },
    alicuota: { type: Number, default: 0, min: [0, 'La alícuota no puede ser negativa'] },
  }),
);

export interface IVilla extends IInmueble {
  tipo: 'villa';
  superficieParcela: number;
  urbanizacion: string;
  habitaciones: number;
  banos: number;
  cocinas: number;
  equipamiento: EquipamientoVilla[];
}
export const VillaModel = InmuebleModel.discriminator<IVilla>(
  'villa',
  new Schema<IVilla>({
    superficieParcela: { type: Number, required: true, min: [0.01, 'La parcela debe ser mayor que 0'] },
    urbanizacion: { type: String, required: true, trim: true },
    habitaciones: entero(1, 'Al menos 1 habitación'),
    banos: entero(1, 'Al menos 1 baño'),
    cocinas: entero(1, 'Al menos 1 cocina'),
    equipamiento: { type: [{ type: String, enum: EQUIPAMIENTO_VILLA }], default: [] },
  }),
);

export interface ILocalComercial extends IInmueble {
  tipo: 'local';
  numeroAccesos: number;
  acondicionamiento: Acondicionamiento;
  vitrina: boolean;
  banos: number;
}
export const LocalComercialModel = InmuebleModel.discriminator<ILocalComercial>(
  'local',
  new Schema<ILocalComercial>({
    numeroAccesos: entero(1, 'Al menos 1 acceso'),
    acondicionamiento: { type: String, required: true, enum: ACONDICIONAMIENTOS },
    vitrina: { type: Boolean, default: false },
    banos: entero(0, 'Los baños no pueden ser negativos'),
  }),
);

export interface IEspacioOficina extends IInmueble {
  tipo: 'oficina';
  puestosTrabajo: number;
  salasReunion: number;
  parqueaderos: number;
  amoblada: boolean;
}
export const EspacioOficinaModel = InmuebleModel.discriminator<IEspacioOficina>(
  'oficina',
  new Schema<IEspacioOficina>({
    puestosTrabajo: entero(1, 'Al menos 1 puesto de trabajo'),
    salasReunion: entero(0, 'No puede ser negativo'),
    parqueaderos: entero(0, 'No puede ser negativo'),
    amoblada: { type: Boolean, default: false },
  }),
);

const MODELOS_POR_TIPO = {
  casa: CasaModel,
  departamento: DepartamentoModel,
  villa: VillaModel,
  local: LocalComercialModel,
  oficina: EspacioOficinaModel,
} satisfies Record<TipoInmueble, unknown>;

/** Devuelve el modelo (subclase) que corresponde al tipo, para crear/actualizar con sus validaciones propias. */
export function modeloPorTipo(tipo: TipoInmueble): Model<IInmueble> {
  return MODELOS_POR_TIPO[tipo] as unknown as Model<IInmueble>;
}

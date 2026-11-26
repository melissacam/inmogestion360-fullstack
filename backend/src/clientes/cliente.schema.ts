import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import type { HydratedDocument } from 'mongoose';
import { MODALIDADES, PATRONES, TIPOS_INMUEBLE, type Modalidad, type TipoInmueble } from '../common/dominio.js';
import { Documento, opcionesEsquema } from '../common/mongo.js';

/** Objeto de valor embebido en el cliente (sin _id propio). */
@Schema({ _id: false })
export class Preferencias {
  @ApiProperty({ enum: TIPOS_INMUEBLE, isArray: true })
  @Prop({ type: [String], enum: TIPOS_INMUEBLE, default: [] })
  tipos: TipoInmueble[];

  @ApiProperty({ type: [String], example: ['Machala'] })
  @Prop({ type: [String], default: [] })
  ciudades: string[];

  @ApiPropertyOptional({ enum: MODALIDADES, nullable: true })
  @Prop({ type: String, enum: [...MODALIDADES, null], default: null })
  modalidad: Modalidad | null;

  @ApiPropertyOptional({ nullable: true, example: 150000 })
  @Prop({ type: Number, min: 0.01, default: null })
  presupuestoMax: number | null;

  @ApiProperty({ example: '' })
  @Prop({ trim: true, default: '' })
  notas: string;
}
const PreferenciasSchema = SchemaFactory.createForClass(Preferencias);

@Schema({ ...opcionesEsquema, collection: 'clientes' })
export class Cliente extends Documento {
  @ApiProperty({ example: '0705678904' })
  @Prop({ required: true, unique: true, trim: true, match: PATRONES.cedula })
  cedula: string;

  @ApiProperty({ example: 'Luis Alberto' })
  @Prop({ required: true, trim: true })
  nombres: string;

  @ApiProperty({ example: 'Romero Pineda' })
  @Prop({ required: true, trim: true })
  apellidos: string;

  @ApiProperty({ example: '0981234567' })
  @Prop({ required: true, trim: true, match: PATRONES.telefono })
  telefono: string;

  @ApiProperty({ example: 'luis.romero@correo.ec' })
  @Prop({ required: true, trim: true, lowercase: true })
  email: string;

  @ApiPropertyOptional({ type: Preferencias, nullable: true })
  @Prop({ type: PreferenciasSchema, default: null })
  preferencias: Preferencias | null;
}

export type ClienteDoc = HydratedDocument<Cliente>;
export const ClienteSchema = SchemaFactory.createForClass(Cliente);
ClienteSchema.index({ apellidos: 1, nombres: 1 });

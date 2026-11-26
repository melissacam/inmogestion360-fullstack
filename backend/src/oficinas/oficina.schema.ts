import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { ApiProperty } from '@nestjs/swagger';
import type { HydratedDocument } from 'mongoose';
import { PATRONES } from '../common/dominio.js';
import { Documento, opcionesEsquema } from '../common/mongo.js';

@Schema({ ...opcionesEsquema, collection: 'oficinas' })
export class Oficina extends Documento {
  @ApiProperty({ example: 'OF-MCH' })
  @Prop({ required: true, unique: true, uppercase: true, trim: true, match: PATRONES.codigoOficina })
  codigo: string;

  @ApiProperty({ example: 'InmoGestión Machala' })
  @Prop({ required: true, trim: true })
  nombre: string;

  @ApiProperty({ example: 'Machala' })
  @Prop({ required: true, trim: true, index: true })
  ciudad: string;

  @ApiProperty({ example: 'Machala' })
  @Prop({ required: true, trim: true })
  canton: string;

  @ApiProperty({ example: 'Av. 25 de Junio y Guayas' })
  @Prop({ required: true, trim: true })
  direccion: string;

  @ApiProperty({ example: '072930450' })
  @Prop({ required: true, trim: true, match: PATRONES.telefono })
  telefono: string;

  @ApiProperty({ example: 'machala@inmogestion360.ec' })
  @Prop({ required: true, trim: true, lowercase: true })
  email: string;

  @ApiProperty({ example: 'Ing. Patricia Valarezo' })
  @Prop({ required: true, trim: true })
  responsable: string;
}

export type OficinaDoc = HydratedDocument<Oficina>;
export const OficinaSchema = SchemaFactory.createForClass(Oficina);

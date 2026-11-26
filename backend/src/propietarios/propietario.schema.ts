import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { ApiProperty } from '@nestjs/swagger';
import type { HydratedDocument } from 'mongoose';
import { PATRONES } from '../common/dominio.js';
import { Documento, opcionesEsquema } from '../common/mongo.js';

@Schema({ ...opcionesEsquema, collection: 'propietarios' })
export class Propietario extends Documento {
  @ApiProperty({ example: '0702345671' })
  @Prop({ required: true, unique: true, trim: true, match: PATRONES.cedula })
  cedula: string;

  @ApiProperty({ example: 'María Fernanda' })
  @Prop({ required: true, trim: true })
  nombres: string;

  @ApiProperty({ example: 'Aguilar Romero' })
  @Prop({ required: true, trim: true })
  apellidos: string;

  @ApiProperty({ example: '0987654321' })
  @Prop({ required: true, trim: true, match: PATRONES.telefono })
  telefono: string;

  @ApiProperty({ example: 'mf.aguilar@correo.ec' })
  @Prop({ required: true, trim: true, lowercase: true })
  email: string;

  @ApiProperty({ example: 'Cdla. Las Brisas, Mz. 4 V. 12, Machala' })
  @Prop({ required: true, trim: true })
  direccion: string;
}

export type PropietarioDoc = HydratedDocument<Propietario>;
export const PropietarioSchema = SchemaFactory.createForClass(Propietario);
PropietarioSchema.index({ apellidos: 1, nombres: 1 });

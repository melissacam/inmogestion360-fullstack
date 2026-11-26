import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { ApiProperty } from '@nestjs/swagger';
import type { HydratedDocument } from 'mongoose';
import { ESTADOS_ARRENDATARIO, type EstadoArrendatario } from '../common/dominio.js';
import { Documento, opcionesEsquema } from '../common/mongo.js';

/** Referencia personal o laboral del arrendatario (embebida). */
@Schema({ _id: false })
export class Referencia {
  @ApiProperty({ example: 'Carlos Pérez' }) @Prop({ required: true, trim: true }) nombre: string;
  @ApiProperty({ example: '0991234567' }) @Prop({ required: true, trim: true }) telefono: string;
  @ApiProperty({ example: 'Jefe inmediato' }) @Prop({ trim: true, default: '' }) relacion: string;
}
const ReferenciaSchema = SchemaFactory.createForClass(Referencia);

@Schema({ ...opcionesEsquema, collection: 'arrendatarios' })
export class Arrendatario extends Documento {
  @ApiProperty({ example: '0706543210', description: 'Cédula, RUC o pasaporte' })
  @Prop({ required: true, unique: true, trim: true, uppercase: true })
  identificacion: string;

  @ApiProperty({ example: 'Ana Lucía' }) @Prop({ required: true, trim: true }) nombres: string;
  @ApiProperty({ example: 'Torres Vega' }) @Prop({ required: true, trim: true }) apellidos: string;
  @ApiProperty({ example: '0987654321' }) @Prop({ required: true, trim: true }) telefono: string;
  @ApiProperty({ example: 'ana.torres@correo.ec' }) @Prop({ required: true, trim: true, lowercase: true }) email: string;
  @ApiProperty({ example: 'Av. 25 de Junio y Guayas' }) @Prop({ trim: true, default: '' }) direccion: string;
  @ApiProperty({ example: 'Docente' }) @Prop({ trim: true, default: '' }) ocupacion: string;

  @ApiProperty({ type: [Referencia] })
  @Prop({ type: [ReferenciaSchema], default: [] })
  referencias: Referencia[];

  @ApiProperty({ enum: ESTADOS_ARRENDATARIO })
  @Prop({ type: String, enum: ESTADOS_ARRENDATARIO, default: 'activo', index: true })
  estado: EstadoArrendatario;
}

export type ArrendatarioDoc = HydratedDocument<Arrendatario>;
export const ArrendatarioSchema = SchemaFactory.createForClass(Arrendatario);
ArrendatarioSchema.index({ apellidos: 1, nombres: 1 });

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { SchemaTypes, type HydratedDocument, type Types } from 'mongoose';
import { ESTADOS_CONTRATO, PATRON_CODIGO_CONTRATO, type EstadoContrato } from '../common/dominio.js';
import { Documento, opcionesEsquema } from '../common/mongo.js';

/** Contrato de arrendamiento. Fechas como YYYY-MM-DD (calendario de Ecuador, sin husos). */
@Schema({ ...opcionesEsquema, collection: 'contratos' })
export class Contrato extends Documento {
  @ApiProperty({ example: 'CTR-2026-0001' })
  @Prop({ required: true, unique: true, match: PATRON_CODIGO_CONTRATO })
  codigo: string;

  @ApiProperty({ type: String }) @Prop({ type: SchemaTypes.ObjectId, ref: 'Inmueble', required: true, index: true }) inmuebleId: Types.ObjectId;
  @ApiProperty({ type: String }) @Prop({ type: SchemaTypes.ObjectId, ref: 'Propietario', required: true, index: true }) propietarioId: Types.ObjectId;
  @ApiProperty({ type: String }) @Prop({ type: SchemaTypes.ObjectId, ref: 'Arrendatario', required: true, index: true }) arrendatarioId: Types.ObjectId;
  @ApiProperty({ type: String }) @Prop({ type: SchemaTypes.ObjectId, ref: 'Oficina', required: true, index: true }) oficinaId: Types.ObjectId;

  @ApiProperty({ example: '2026-12-01' }) @Prop({ required: true }) fechaInicio: string;
  @ApiProperty({ example: '2027-11-30' }) @Prop({ required: true }) fechaFin: string;

  @ApiProperty({ example: 650 }) @Prop({ required: true, min: 0.01 }) canonMensual: number;
  @ApiProperty({ example: 650, description: 'Garantía pactada' }) @Prop({ required: true, min: 0, default: 0 }) garantia: number;
  @ApiProperty({ example: 5, description: 'Día del mes en que vence cada cuota (1–28)' }) @Prop({ required: true, min: 1, max: 28 }) diaVencimiento: number;

  @ApiProperty() @Prop({ trim: true, default: '' }) condiciones: string;
  @ApiProperty() @Prop({ trim: true, default: '' }) observaciones: string;

  @ApiProperty({ enum: ESTADOS_CONTRATO })
  @Prop({ type: String, enum: ESTADOS_CONTRATO, default: 'pendiente', index: true })
  estado: EstadoContrato;

  @ApiPropertyOptional({ type: String, nullable: true, description: 'Contrato renovado (el anterior)' })
  @Prop({ type: SchemaTypes.ObjectId, ref: 'Contrato', default: null })
  contratoAnteriorId: Types.ObjectId | null;

  @ApiPropertyOptional({ nullable: true }) @Prop({ type: Date, default: null }) fechaActivacion: Date | null;
  @ApiPropertyOptional({ nullable: true }) @Prop({ type: Date, default: null }) fechaCierre: Date | null;
  @ApiPropertyOptional() @Prop({ trim: true, default: '' }) motivoCierre: string;
}

export type ContratoDoc = HydratedDocument<Contrato>;
export const ContratoSchema = SchemaFactory.createForClass(Contrato);
ContratoSchema.index({ inmuebleId: 1, estado: 1, fechaInicio: 1, fechaFin: 1 });
ContratoSchema.index({ estado: 1, fechaFin: 1 });
ContratoSchema.virtual('inmueble', { ref: 'Inmueble', localField: 'inmuebleId', foreignField: '_id', justOne: true });
ContratoSchema.virtual('propietario', { ref: 'Propietario', localField: 'propietarioId', foreignField: '_id', justOne: true });
ContratoSchema.virtual('arrendatario', { ref: 'Arrendatario', localField: 'arrendatarioId', foreignField: '_id', justOne: true });
ContratoSchema.virtual('oficina', { ref: 'Oficina', localField: 'oficinaId', foreignField: '_id', justOne: true });

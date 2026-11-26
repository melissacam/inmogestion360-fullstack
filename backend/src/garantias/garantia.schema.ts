import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { SchemaTypes, type HydratedDocument, type Types } from 'mongoose';
import { TIPOS_MOVIMIENTO_GARANTIA, type TipoMovimientoGarantia } from '../common/dominio.js';
import { Documento, opcionesEsquema } from '../common/mongo.js';

@Schema({ _id: true, timestamps: false })
export class MovimientoGarantia {
  @ApiProperty({ type: String }) _id: Types.ObjectId;
  @ApiProperty({ enum: TIPOS_MOVIMIENTO_GARANTIA }) @Prop({ type: String, required: true, enum: TIPOS_MOVIMIENTO_GARANTIA }) tipo: TipoMovimientoGarantia;
  @ApiProperty({ example: 100 }) @Prop({ required: true, min: 0.01 }) monto: number;
  @ApiProperty({ example: '2027-12-02' }) @Prop({ required: true }) fecha: string;
  @ApiProperty({ example: 'Reparación de pintura' }) @Prop({ trim: true, default: '' }) justificacion: string;
  @ApiPropertyOptional({ type: String }) @Prop({ type: SchemaTypes.ObjectId, ref: 'Usuario', default: null }) registradoPor: Types.ObjectId | null;
}
const MovimientoSchema = SchemaFactory.createForClass(MovimientoGarantia);

/** Garantía de un contrato. saldo = recibido - descuentos - devoluciones (saldo por devolver). */
@Schema({ ...opcionesEsquema, collection: 'garantias' })
export class Garantia extends Documento {
  @ApiProperty({ type: String }) @Prop({ type: SchemaTypes.ObjectId, ref: 'Contrato', required: true, unique: true }) contratoId: Types.ObjectId;
  @ApiProperty({ type: String }) @Prop({ type: SchemaTypes.ObjectId, ref: 'Arrendatario', required: true, index: true }) arrendatarioId: Types.ObjectId;
  @ApiProperty({ type: String }) @Prop({ type: SchemaTypes.ObjectId, ref: 'Oficina', required: true, index: true }) oficinaId: Types.ObjectId;
  @ApiProperty({ example: 650 }) @Prop({ required: true, min: 0 }) montoRecibido: number;
  @ApiProperty({ example: 0 }) @Prop({ required: true, min: 0, default: 0 }) totalDescuentos: number;
  @ApiProperty({ example: 0 }) @Prop({ required: true, min: 0, default: 0 }) totalDevuelto: number;
  @ApiProperty({ example: 650 }) @Prop({ required: true, min: 0, index: true }) saldo: number;
  @ApiProperty({ type: [MovimientoGarantia] }) @Prop({ type: [MovimientoSchema], default: [] }) movimientos: MovimientoGarantia[];
}

export type GarantiaDoc = HydratedDocument<Garantia>;
export const GarantiaSchema = SchemaFactory.createForClass(Garantia);
GarantiaSchema.virtual('contrato', { ref: 'Contrato', localField: 'contratoId', foreignField: '_id', justOne: true });
GarantiaSchema.virtual('arrendatario', { ref: 'Arrendatario', localField: 'arrendatarioId', foreignField: '_id', justOne: true });

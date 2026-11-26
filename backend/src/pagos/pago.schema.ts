import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { SchemaTypes, type HydratedDocument, type Types } from 'mongoose';
import { ESTADOS_PAGO, METODOS_PAGO, type EstadoPago, type MetodoPago } from '../common/dominio.js';
import { Documento, opcionesEsquema } from '../common/mongo.js';

/** Abono (pago parcial o total) de una cuota. */
@Schema({ _id: true, timestamps: false })
export class Abono {
  @ApiProperty({ type: String }) _id: Types.ObjectId;
  @ApiProperty({ example: '2026-12-05' }) @Prop({ required: true }) fecha: string;
  @ApiProperty({ example: 300 }) @Prop({ required: true, min: 0.01 }) monto: number;
  @ApiProperty({ enum: METODOS_PAGO }) @Prop({ type: String, required: true, enum: METODOS_PAGO }) metodo: MetodoPago;
  @ApiProperty({ example: 'TRF-102938' }) @Prop({ trim: true, default: '' }) comprobante: string;
  @ApiProperty() @Prop({ trim: true, default: '' }) observacion: string;
  @ApiPropertyOptional({ type: String }) @Prop({ type: SchemaTypes.ObjectId, ref: 'Usuario', default: null }) registradoPor: Types.ObjectId | null;
}
const AbonoSchema = SchemaFactory.createForClass(Abono);

/**
 * Cuota mensual de un contrato (se generan al activarlo). El `estado` guardado es pendiente/parcial/pagado;
 * "vencido" se calcula al consultar (fechaVencimiento < hoy y saldo > 0).
 */
@Schema({ ...opcionesEsquema, collection: 'pagos' })
export class Pago extends Documento {
  @ApiProperty({ type: String }) @Prop({ type: SchemaTypes.ObjectId, ref: 'Contrato', required: true }) contratoId: Types.ObjectId;
  @ApiProperty({ type: String }) @Prop({ type: SchemaTypes.ObjectId, ref: 'Arrendatario', required: true, index: true }) arrendatarioId: Types.ObjectId;
  @ApiProperty({ type: String }) @Prop({ type: SchemaTypes.ObjectId, ref: 'Inmueble', required: true }) inmuebleId: Types.ObjectId;
  @ApiProperty({ type: String }) @Prop({ type: SchemaTypes.ObjectId, ref: 'Oficina', required: true, index: true }) oficinaId: Types.ObjectId;

  @ApiProperty({ example: '2026-12', description: 'Periodo AAAA-MM' }) @Prop({ required: true }) periodo: string;
  @ApiProperty({ example: 1 }) @Prop({ required: true, min: 1 }) numeroCuota: number;
  @ApiProperty({ example: '2026-12-05' }) @Prop({ required: true, index: true }) fechaVencimiento: string;
  @ApiProperty({ example: 650 }) @Prop({ required: true, min: 0.01 }) monto: number;
  @ApiProperty({ example: 300 }) @Prop({ required: true, min: 0, default: 0 }) pagado: number;

  @ApiProperty({ enum: ESTADOS_PAGO }) @Prop({ type: String, enum: ESTADOS_PAGO, default: 'pendiente', index: true }) estado: EstadoPago;

  @ApiProperty({ type: [Abono] }) @Prop({ type: [AbonoSchema], default: [] }) abonos: Abono[];
}

export type PagoDoc = HydratedDocument<Pago>;
export const PagoSchema = SchemaFactory.createForClass(Pago);
PagoSchema.index({ contratoId: 1, periodo: 1 }, { unique: true });
PagoSchema.virtual('contrato', { ref: 'Contrato', localField: 'contratoId', foreignField: '_id', justOne: true });
PagoSchema.virtual('arrendatario', { ref: 'Arrendatario', localField: 'arrendatarioId', foreignField: '_id', justOne: true });
PagoSchema.virtual('inmueble', { ref: 'Inmueble', localField: 'inmuebleId', foreignField: '_id', justOne: true });

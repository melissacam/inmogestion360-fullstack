import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { SchemaTypes, type HydratedDocument, type Types } from 'mongoose';
import {
  ACCIONES_HISTORIAL,
  ESTADOS_VISITA,
  ESTADOS_VISITA_ACTIVOS,
  PATRONES,
  type AccionHistorial,
  type EstadoVisita,
  type TipoInmueble,
} from '../common/dominio.js';
import { Documento, opcionesEsquema } from '../common/mongo.js';

@Schema({ _id: false })
export class EstadoAnterior {
  @ApiPropertyOptional() @Prop() fecha?: string;
  @ApiPropertyOptional() @Prop() hora?: string;
  @ApiPropertyOptional({ enum: ESTADOS_VISITA }) @Prop({ type: String, enum: ESTADOS_VISITA }) estado?: EstadoVisita;
}
const EstadoAnteriorSchema = SchemaFactory.createForClass(EstadoAnterior);

/** Entrada del historial de cambios de la visita (auditoría embebida). */
@Schema({ _id: false })
export class CambioVisita {
  @ApiProperty({ format: 'date-time' }) @Prop({ required: true, default: () => new Date() }) fecha: Date;
  @ApiProperty({ enum: ACCIONES_HISTORIAL }) @Prop({ type: String, required: true, enum: ACCIONES_HISTORIAL }) accion: AccionHistorial;
  @ApiProperty() @Prop({ default: '' }) detalle: string;
  @ApiPropertyOptional({ type: EstadoAnterior, nullable: true }) @Prop({ type: EstadoAnteriorSchema, default: null }) anterior?: EstadoAnterior | null;
}
const CambioVisitaSchema = SchemaFactory.createForClass(CambioVisita);

/** Copia mínima del inmueble, guardada cuando éste se elimina (regla 7). */
@Schema({ _id: false })
export class InmuebleSnapshot {
  @ApiProperty() @Prop() referencia: string;
  @ApiProperty() @Prop({ type: String }) tipo: TipoInmueble;
  @ApiProperty() @Prop() direccion: string;
  @ApiProperty() @Prop() ciudad: string;
}
const InmuebleSnapshotSchema = SchemaFactory.createForClass(InmuebleSnapshot);

@Schema({ ...opcionesEsquema, collection: 'visitas' })
export class Visita extends Documento {
  @ApiProperty({ type: String }) @Prop({ type: SchemaTypes.ObjectId, ref: 'Inmueble', required: true, index: true }) inmuebleId: Types.ObjectId;
  @ApiProperty({ type: String }) @Prop({ type: SchemaTypes.ObjectId, ref: 'Cliente', required: true, index: true }) clienteId: Types.ObjectId;

  @ApiProperty({ example: '2026-12-15', description: 'YYYY-MM-DD (hora local de Ecuador)' })
  @Prop({ required: true, match: PATRONES.fecha })
  fecha: string;

  @ApiProperty({ example: '10:30' })
  @Prop({ required: true, match: PATRONES.hora })
  hora: string;

  @ApiProperty({ enum: ESTADOS_VISITA })
  @Prop({ type: String, required: true, enum: ESTADOS_VISITA, default: 'programada', index: true })
  estado: EstadoVisita;

  @ApiProperty() @Prop({ trim: true, default: '' }) comentario: string;
  @ApiPropertyOptional({ nullable: true, minimum: 1, maximum: 5 }) @Prop({ type: Number, min: 1, max: 5, default: null }) calificacion: number | null;
  @ApiProperty() @Prop({ trim: true, default: '' }) motivoCancelacion: string;
  @ApiProperty({ type: [CambioVisita] }) @Prop({ type: [CambioVisitaSchema], default: [] }) historialCambios: CambioVisita[];
  @ApiProperty() @Prop({ default: false }) inmuebleEliminado: boolean;
  @ApiPropertyOptional({ type: InmuebleSnapshot, nullable: true }) @Prop({ type: InmuebleSnapshotSchema, default: null }) inmuebleSnapshot: InmuebleSnapshot | null;
}

export type VisitaDoc = HydratedDocument<Visita>;
export const VisitaSchema = SchemaFactory.createForClass(Visita);

/**
 * Regla 5: no puede haber dos visitas ACTIVAS en el mismo inmueble, fecha y hora.
 * El índice es parcial: las canceladas/realizadas no ocupan la franja.
 */
VisitaSchema.index(
  { inmuebleId: 1, fecha: 1, hora: 1 },
  {
    unique: true,
    name: 'uniq_visita_activa_inmueble_franja',
    partialFilterExpression: { estado: { $in: [...ESTADOS_VISITA_ACTIVOS] } },
  },
);
VisitaSchema.index({ clienteId: 1, fecha: 1, hora: 1 });
VisitaSchema.index({ fecha: 1, hora: 1 });

VisitaSchema.virtual('inmueble', { ref: 'Inmueble', localField: 'inmuebleId', foreignField: '_id', justOne: true });
VisitaSchema.virtual('cliente', { ref: 'Cliente', localField: 'clienteId', foreignField: '_id', justOne: true });

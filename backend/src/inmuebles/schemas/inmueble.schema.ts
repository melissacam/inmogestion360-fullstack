import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { SchemaTypes, type HydratedDocument, type Types } from 'mongoose';
import {
  ESTADOS_INMUEBLE,
  MODALIDADES,
  PATRONES,
  TIPOS_INMUEBLE,
  type EstadoInmueble,
  type Modalidad,
  type TipoInmueble,
} from '../../common/dominio.js';
import { Documento, opcionesEsquema } from '../../common/mongo.js';

/** Objeto de valor Precio (composición: embebido en el inmueble, sin _id). */
@Schema({ _id: false })
export class Precio {
  @ApiPropertyOptional({ nullable: true, example: 125000 })
  @Prop({ type: Number, min: [0.01, 'El precio de venta debe ser mayor que 0'] })
  venta?: number | null;

  @ApiPropertyOptional({ nullable: true, example: 650 })
  @Prop({ type: Number, min: [0.01, 'El canon de alquiler debe ser mayor que 0'] })
  alquilerMensual?: number | null;

  @ApiProperty({ enum: ['USD'], default: 'USD' })
  @Prop({ type: String, enum: ['USD'], default: 'USD' })
  moneda: 'USD';
}
export const PrecioSchema = SchemaFactory.createForClass(Precio);

/** Imagen de galería por URL (objeto de valor embebido, Fase 1). Las imágenes subidas viven en la colección `imagenes`. */
@Schema({ _id: false })
export class ImagenGaleria {
  @ApiProperty({ example: 'https://images.unsplash.com/photo-1484154218962-a197022b5858?w=1200&q=80' })
  @Prop({ required: true, trim: true })
  url: string;

  @ApiProperty({ example: 'Cocina' })
  @Prop({ trim: true, default: '' })
  descripcion: string;

  @ApiProperty({ example: 0 })
  @Prop({ type: Number, min: 0, default: 0 })
  orden: number;
}
export const ImagenGaleriaSchema = SchemaFactory.createForClass(ImagenGaleria);

/** Clase base abstracta del dominio: una colección `inmuebles` con discriminator `tipo`. */
@Schema({ ...opcionesEsquema, collection: 'inmuebles', discriminatorKey: 'tipo' })
export class Inmueble extends Documento {
  @ApiProperty({ example: 'INM-MCH-001' })
  @Prop({ required: true, unique: true, uppercase: true, trim: true, match: PATRONES.referencia })
  referencia: string;

  @ApiProperty({ enum: TIPOS_INMUEBLE })
  @Prop({ type: String, required: true, enum: TIPOS_INMUEBLE })
  tipo: TipoInmueble;

  @ApiProperty({ example: 140 })
  @Prop({ required: true, min: [0.01, 'La superficie debe ser mayor que 0'] })
  superficie: number;

  @ApiProperty() @Prop({ required: true, trim: true }) direccion: string;
  @ApiProperty({ example: 'Machala' }) @Prop({ required: true, trim: true }) ciudad: string;
  @ApiProperty({ example: 'Machala' }) @Prop({ required: true, trim: true }) canton: string;
  @ApiProperty({ example: 'Las Brisas' }) @Prop({ required: true, trim: true }) zona: string;
  @ApiProperty() @Prop({ trim: true, default: '' }) descripcion: string;

  @ApiProperty({ enum: ESTADOS_INMUEBLE })
  @Prop({ type: String, required: true, enum: ESTADOS_INMUEBLE, default: 'disponible' })
  estado: EstadoInmueble;

  @ApiProperty({ enum: MODALIDADES })
  @Prop({ type: String, required: true, enum: MODALIDADES })
  modalidad: Modalidad;

  @ApiProperty({ type: Precio })
  @Prop({ type: PrecioSchema, required: true })
  precio: Precio;

  @ApiProperty({ description: 'URL de la imagen principal (externa o /uploads/… si se subió por la API)' })
  @Prop({ required: true, trim: true })
  imagenPrincipal: string;

  @ApiProperty({ type: [ImagenGaleria] })
  @Prop({ type: [ImagenGaleriaSchema], default: [] })
  galeria: ImagenGaleria[];

  @ApiProperty({ type: String })
  @Prop({ type: SchemaTypes.ObjectId, ref: 'Propietario', required: true, index: true })
  propietarioId: Types.ObjectId;

  @ApiProperty({ type: String })
  @Prop({ type: SchemaTypes.ObjectId, ref: 'Oficina', required: true, index: true })
  oficinaResponsableId: Types.ObjectId;

  @ApiPropertyOptional({ type: String, nullable: true, description: 'Oficina que custodia las llaves (null = la responsable)' })
  @Prop({ type: SchemaTypes.ObjectId, ref: 'Oficina', default: null, index: true })
  oficinaLlavesId: Types.ObjectId | null;
}

export type InmuebleDoc = HydratedDocument<Inmueble>;
export const InmuebleSchema = SchemaFactory.createForClass(Inmueble);

// Índices de búsqueda (consultas y dashboard)
InmuebleSchema.index({ ciudad: 1 });
InmuebleSchema.index({ tipo: 1 });
InmuebleSchema.index({ modalidad: 1 });
InmuebleSchema.index({ estado: 1 });
InmuebleSchema.index({ estado: 1, modalidad: 1, ciudad: 1 });

// Relaciones pobladas como virtuals: los *Id originales se conservan en la respuesta.
InmuebleSchema.virtual('propietario', { ref: 'Propietario', localField: 'propietarioId', foreignField: '_id', justOne: true });
InmuebleSchema.virtual('oficinaResponsable', { ref: 'Oficina', localField: 'oficinaResponsableId', foreignField: '_id', justOne: true });
InmuebleSchema.virtual('oficinaLlaves', { ref: 'Oficina', localField: 'oficinaLlavesId', foreignField: '_id', justOne: true });

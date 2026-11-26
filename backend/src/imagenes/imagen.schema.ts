import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { ApiProperty } from '@nestjs/swagger';
import { SchemaTypes, type HydratedDocument, type Types } from 'mongoose';
import { Documento, opcionesEsquema } from '../common/mongo.js';

/** Imagen subida por la API (archivo en `uploads/`, servido en `/uploads/<archivo>`). */
@Schema({ ...opcionesEsquema, collection: 'imagenes' })
export class Imagen extends Documento {
  @ApiProperty({ type: String }) @Prop({ type: SchemaTypes.ObjectId, ref: 'Inmueble', required: true, index: true }) inmuebleId: Types.ObjectId;
  @ApiProperty({ example: '6b08…-a1b2.webp' }) @Prop({ required: true }) archivo: string;
  @ApiProperty({ example: '/uploads/6b08…-a1b2.webp' }) @Prop({ required: true }) url: string;
  @ApiProperty({ example: 'fachada.jpg' }) @Prop({ trim: true, default: '' }) nombreOriginal: string;
  @ApiProperty({ example: 'image/webp' }) @Prop({ required: true }) mime: string;
  @ApiProperty({ example: 345678 }) @Prop({ required: true }) tamano: number;
  @ApiProperty({ example: false }) @Prop({ type: Boolean, default: false }) principal: boolean;
}

export type ImagenDoc = HydratedDocument<Imagen>;
export const ImagenSchema = SchemaFactory.createForClass(Imagen);

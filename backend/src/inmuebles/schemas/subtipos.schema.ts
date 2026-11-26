/**
 * Subclases de Inmueble (discriminators de Mongoose sobre la colección `inmuebles`).
 * Cada clase declara sólo sus campos propios; Mongoose los combina con los de la base.
 */
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { ApiProperty, IntersectionType } from '@nestjs/swagger';
import {
  ACONDICIONAMIENTOS,
  EQUIPAMIENTO_VILLA,
  type Acondicionamiento,
  type EquipamientoVilla,
  type TipoInmueble,
} from '../../common/dominio.js';
import { Inmueble } from './inmueble.schema.js';

const entero = (min: number, msg: string) => ({
  type: Number,
  required: true,
  min: [min, msg] as [number, string],
  validate: { validator: Number.isInteger, message: 'Debe ser un número entero' },
});

@Schema()
export class CamposCasa {
  @ApiProperty({ minimum: 1 }) @Prop(entero(1, 'Al menos 1 habitación')) habitaciones: number;
  @ApiProperty({ minimum: 1 }) @Prop(entero(1, 'Al menos 1 baño')) banos: number;
  @ApiProperty({ minimum: 1 }) @Prop(entero(1, 'Al menos 1 planta')) plantas: number;
  @ApiProperty() @Prop({ default: false }) garaje: boolean;
  @ApiProperty() @Prop({ default: false }) patio: boolean;
}

@Schema()
export class CamposDepartamento {
  @ApiProperty({ minimum: 0 }) @Prop(entero(0, 'El piso no puede ser negativo')) piso: number;
  @ApiProperty({ minimum: 1 }) @Prop(entero(1, 'Al menos 1 habitación')) habitaciones: number;
  @ApiProperty({ minimum: 1 }) @Prop(entero(1, 'Al menos 1 baño')) banos: number;
  @ApiProperty() @Prop({ default: false }) ascensor: boolean;
  @ApiProperty({ minimum: 0 }) @Prop({ default: 0, min: [0, 'La alícuota no puede ser negativa'] }) alicuota: number;
}

@Schema()
export class CamposVilla {
  @ApiProperty() @Prop({ required: true, min: [0.01, 'La parcela debe ser mayor que 0'] }) superficieParcela: number;
  @ApiProperty() @Prop({ required: true, trim: true }) urbanizacion: string;
  @ApiProperty({ minimum: 1 }) @Prop(entero(1, 'Al menos 1 habitación')) habitaciones: number;
  @ApiProperty({ minimum: 1 }) @Prop(entero(1, 'Al menos 1 baño')) banos: number;
  @ApiProperty({ minimum: 1 }) @Prop(entero(1, 'Al menos 1 cocina')) cocinas: number;
  @ApiProperty({ enum: EQUIPAMIENTO_VILLA, isArray: true })
  @Prop({ type: [String], enum: EQUIPAMIENTO_VILLA, default: [] })
  equipamiento: EquipamientoVilla[];
}

@Schema()
export class CamposLocal {
  @ApiProperty({ minimum: 1 }) @Prop(entero(1, 'Al menos 1 acceso')) numeroAccesos: number;
  @ApiProperty({ enum: ACONDICIONAMIENTOS })
  @Prop({ type: String, required: true, enum: ACONDICIONAMIENTOS })
  acondicionamiento: Acondicionamiento;
  @ApiProperty() @Prop({ default: false }) vitrina: boolean;
  @ApiProperty({ minimum: 0 }) @Prop(entero(0, 'Los baños no pueden ser negativos')) banos: number;
}

@Schema()
export class CamposOficina {
  @ApiProperty({ minimum: 1 }) @Prop(entero(1, 'Al menos 1 puesto de trabajo')) puestosTrabajo: number;
  @ApiProperty({ minimum: 0 }) @Prop(entero(0, 'No puede ser negativo')) salasReunion: number;
  @ApiProperty({ minimum: 0 }) @Prop(entero(0, 'No puede ser negativo')) parqueaderos: number;
  @ApiProperty() @Prop({ default: false }) amoblada: boolean;
}

/** Discriminators: nombre del modelo y valor de `tipo`. */
export const SUBTIPOS = [
  { name: 'Casa', value: 'casa', schema: SchemaFactory.createForClass(CamposCasa) },
  { name: 'Departamento', value: 'departamento', schema: SchemaFactory.createForClass(CamposDepartamento) },
  { name: 'Villa', value: 'villa', schema: SchemaFactory.createForClass(CamposVilla) },
  { name: 'LocalComercial', value: 'local', schema: SchemaFactory.createForClass(CamposLocal) },
  { name: 'EspacioOficina', value: 'oficina', schema: SchemaFactory.createForClass(CamposOficina) },
] as const satisfies readonly { name: string; value: TipoInmueble; schema: unknown }[];

export const MODELO_POR_TIPO: Record<TipoInmueble, string> = Object.fromEntries(SUBTIPOS.map((s) => [s.value, s.name])) as Record<
  TipoInmueble,
  string
>;

// Clases de documentación para Swagger (base + campos propios).
export class Casa extends IntersectionType(Inmueble, CamposCasa) {}
export class Departamento extends IntersectionType(Inmueble, CamposDepartamento) {}
export class Villa extends IntersectionType(Inmueble, CamposVilla) {}
export class LocalComercial extends IntersectionType(Inmueble, CamposLocal) {}
export class EspacioOficina extends IntersectionType(Inmueble, CamposOficina) {}

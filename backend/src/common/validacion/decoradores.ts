/**
 * Decoradores compuestos de validación + documentación (class-validator + class-transformer + Swagger).
 * Con `stopAtFirstError`, el orden importa: en `applyDecorators` el primero de la lista se evalúa primero,
 * así «Campo obligatorio» aparece antes que un error de formato.
 */
import { applyDecorators } from '@nestjs/common';
import { ApiProperty, ApiPropertyOptional, type ApiPropertyOptions } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsPositive,
  IsBoolean,
  IsDefined,
  IsEmail,
  IsIn,
  IsInt,
  IsMongoId,
  IsNotEmpty,
  IsNumber,
  IsString,
  IsUrl,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
  registerDecorator,
  type ValidationOptions,
} from 'class-validator';
import { PATRONES } from '../dominio.js';
import { esFechaCalendario } from '../utils/tiempo.js';

type Api = ApiPropertyOptions;

const minuscula = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

/** Recorta espacios en los strings (deja intactos otros tipos para que fallen su validación). */
export const Recortar = () => Transform(({ value }) => (typeof value === 'string' ? value.trim() : value));

/** Puede omitirse, pero no enviarse como `null` (`@IsOptional` dejaría pasar `null`). */
export const Opcional = () => ValidateIf((_, v) => v !== undefined);

/** Puede omitirse o ser `null`. */
export const Anulable = () => ValidateIf((_, v) => v !== undefined && v !== null);

/** Texto obligatorio. Mensaje neutro en género: «Campo obligatorio: la dirección». */
export function TextoRequerido(etiqueta: string, max = 160, api: Api = {}) {
  const obligatorio = `Campo obligatorio: ${minuscula(etiqueta)}`;
  return applyDecorators(
    ApiProperty({ maxLength: max, ...api }),
    Recortar(),
    IsDefined({ message: obligatorio }),
    IsString({ message: `${etiqueta} debe ser un texto` }),
    IsNotEmpty({ message: obligatorio }),
    MaxLength(max, { message: `${etiqueta}: máximo ${max} caracteres` }),
  );
}

/** Texto opcional (por defecto cadena vacía en el servicio). */
export function TextoOpcional(etiqueta: string, max = 1000, api: Api = {}) {
  return applyDecorators(
    ApiPropertyOptional({ maxLength: max, ...api }),
    Recortar(),
    Opcional(),
    IsString({ message: `${etiqueta} debe ser un texto` }),
    MaxLength(max, { message: `${etiqueta}: máximo ${max} caracteres` }),
  );
}

export function Cedula(api: Api = {}) {
  return applyDecorators(
    ApiProperty({ example: '0702345671', pattern: '^\\d{10}$', description: 'Cédula ecuatoriana (10 dígitos)', ...api }),
    Recortar(),
    IsDefined({ message: 'Campo obligatorio: la cédula' }),
    IsString({ message: 'La cédula debe ser un texto' }),
    Matches(PATRONES.cedula, { message: 'La cédula debe tener exactamente 10 dígitos' }),
  );
}

export function Telefono(api: Api = {}) {
  return applyDecorators(
    ApiProperty({ example: '0991234567', description: 'Celular (09…), fijo (07…) o internacional (+593…)', ...api }),
    Transform(({ value }) => (typeof value === 'string' ? value.trim().replace(/[\s-]/g, '') : value)),
    IsDefined({ message: 'Campo obligatorio: el teléfono' }),
    IsString({ message: 'El teléfono debe ser un texto' }),
    Matches(PATRONES.telefono, { message: 'Teléfono inválido (ej. 0991234567, 072123456 o +593991234567)' }),
  );
}

export function Correo(api: Api = {}) {
  return applyDecorators(
    ApiProperty({ example: 'nombre@correo.ec', format: 'email', ...api }),
    Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value)),
    IsDefined({ message: 'Campo obligatorio: el correo electrónico' }),
    IsEmail({}, { message: 'Correo electrónico inválido' }),
  );
}

export function UrlImagen(etiqueta = 'La URL de la imagen', api: Api = {}) {
  return applyDecorators(
    ApiProperty({ example: 'https://images.unsplash.com/photo-1568605114967-8130f3a36994?w=1200&q=80', ...api }),
    Recortar(),
    IsDefined({ message: `Campo obligatorio: ${minuscula(etiqueta)}` }),
    IsUrl(
      { protocols: ['http', 'https'], require_protocol: true, require_tld: false },
      { message: 'URL de imagen inválida (debe empezar por http:// o https://)' },
    ),
  );
}

/** Identificador de MongoDB (ObjectId de 24 caracteres hexadecimales). */
export function IdMongo(etiqueta: string, api: Api = {}) {
  return applyDecorators(
    ApiProperty({ example: '665f1c2b9a1e4b0012345678', description: `Id de ${minuscula(etiqueta)}`, ...api }),
    IsDefined({ message: `Campo obligatorio: ${minuscula(etiqueta)}` }),
    IsMongoId({ message: `${etiqueta}: identificador inválido (se espera un ObjectId de 24 caracteres hex)` }),
  );
}

/** Id de MongoDB opcional (puede omitirse o ser null). */
export function IdMongoOpcional(etiqueta: string, api: Api = {}) {
  return applyDecorators(
    ApiPropertyOptional({ example: '665f1c2b9a1e4b0012345678', nullable: true, ...api }),
    Anulable(),
    IsMongoId({ message: `${etiqueta}: identificador inválido (se espera un ObjectId de 24 caracteres hex)` }),
  );
}

/** Número > 0 (precios, superficies, montos). */
export function Positivo(etiqueta: string, api: Api = {}) {
  return applyDecorators(
    ApiProperty({ type: Number, exclusiveMinimum: true, minimum: 0, ...api }),
    IsDefined({ message: `Campo obligatorio: ${minuscula(etiqueta)}` }),
    IsNumber({ allowNaN: false, allowInfinity: false }, { message: `${etiqueta} debe ser un número` }),
    IsPositive({ message: `${etiqueta} debe ser mayor que 0` }),
  );
}

/** Entero con mínimo (y máximo opcional). */
export function Entero(etiqueta: string, min: number, max?: number, api: Api = {}) {
  return applyDecorators(
    ApiProperty({ type: Number, minimum: min, ...(max != null ? { maximum: max } : {}), ...api }),
    IsDefined({ message: `Campo obligatorio: ${minuscula(etiqueta)}` }),
    IsNumber({ allowNaN: false, allowInfinity: false }, { message: `${etiqueta} debe ser un número` }),
    IsInt({ message: `${etiqueta} debe ser un número entero` }),
    Min(min, { message: `${etiqueta}: mínimo ${min}` }),
    ...(max != null ? [Max(max, { message: `${etiqueta}: máximo ${max}` })] : []),
  );
}

export function Booleano(etiqueta: string, api: Api = {}) {
  return applyDecorators(
    ApiPropertyOptional({ type: Boolean, default: false, ...api }),
    Opcional(),
    IsBoolean({ message: `${etiqueta} debe ser verdadero o falso` }),
  );
}

/** Valor de una enumeración (obligatorio). */
export function Enumerado(etiqueta: string, valores: readonly string[], api: Api = {}) {
  return applyDecorators(
    ApiProperty({ enum: valores, ...api }),
    IsDefined({ message: `Campo obligatorio: ${minuscula(etiqueta)}` }),
    IsIn(valores as string[], { message: `${etiqueta} debe ser uno de: ${valores.join(', ')}` }),
  );
}

/** Valor de una enumeración (opcional; el servicio aplica el valor por defecto). */
export function EnumeradoOpcional(etiqueta: string, valores: readonly string[], api: Api = {}) {
  return applyDecorators(
    ApiPropertyOptional({ enum: valores, ...api }),
    Opcional(),
    IsIn(valores as string[], { message: `${etiqueta} debe ser uno de: ${valores.join(', ')}` }),
  );
}

/** Objeto anidado validado con su propia clase. */
export function Anidado(etiqueta: string, clase: () => new () => object, api: Api = {}) {
  return applyDecorators(
    ApiProperty({ type: clase, ...api }),
    IsDefined({ message: `Campo obligatorio: ${minuscula(etiqueta)}` }),
    ValidateNested({ message: `${etiqueta} debe ser un objeto válido` }),
    Type(clase),
  );
}

/** Lista de objetos anidados. */
export function ListaAnidada(etiqueta: string, clase: () => new () => object, max: number, api: Api = {}) {
  return applyDecorators(
    ApiPropertyOptional({ type: clase, isArray: true, maxItems: max, ...api }),
    Opcional(),
    IsArray({ message: `${etiqueta} debe ser una lista` }),
    ArrayMaxSize(max, { message: `${etiqueta}: máximo ${max} elementos` }),
    ValidateNested({ each: true }),
    Type(clase),
  );
}

/** Obligatorio (texto no vacío o valor definido) cuando se cumple una condición sobre el objeto. */
export function RequeridoSi<T>(condicion: (objeto: T) => boolean, mensaje: string) {
  return (objeto: object, propiedad: string | symbol) =>
    registerDecorator({
      name: 'requeridoSi',
      target: objeto.constructor,
      propertyName: String(propiedad),
      options: { message: mensaje },
      validator: {
        validate: (v: unknown, args) =>
          !condicion(args?.object as T) || (v !== undefined && v !== null && (typeof v !== 'string' || v.trim().length > 0)),
      },
    });
}

// ─────────────────────────── Fechas y horas ───────────────────────────

function EsFechaCalendario(opciones?: ValidationOptions) {
  return (objeto: object, propiedad: string | symbol) =>
    registerDecorator({
      name: 'esFechaCalendario',
      target: objeto.constructor,
      propertyName: String(propiedad),
      options: opciones,
      validator: { validate: (v: unknown) => esFechaCalendario(v) },
    });
}

/** Fecha calendario real en formato YYYY-MM-DD. */
export function Fecha(etiqueta = 'La fecha', api: Api = {}) {
  return applyDecorators(
    ApiProperty({ example: '2026-12-15', format: 'date', ...api }),
    IsDefined({ message: `Campo obligatorio: ${minuscula(etiqueta)}` }),
    Matches(PATRONES.fecha, { message: `${etiqueta} debe tener formato YYYY-MM-DD` }),
    EsFechaCalendario({ message: `${etiqueta} no existe en el calendario` }),
  );
}

export function FechaOpcional(etiqueta = 'La fecha', api: Api = {}) {
  return applyDecorators(
    ApiPropertyOptional({ example: '2026-12-15', format: 'date', ...api }),
    Opcional(),
    Matches(PATRONES.fecha, { message: `${etiqueta} debe tener formato YYYY-MM-DD` }),
    EsFechaCalendario({ message: `${etiqueta} no existe en el calendario` }),
  );
}

export function Hora(etiqueta = 'La hora', api: Api = {}) {
  return applyDecorators(
    ApiProperty({ example: '10:30', pattern: '^([01]\\d|2[0-3]):[0-5]\\d$', ...api }),
    IsDefined({ message: `Campo obligatorio: ${minuscula(etiqueta)}` }),
    Matches(PATRONES.hora, { message: `${etiqueta} debe tener formato HH:mm (24 h)` }),
  );
}

// ─────────────────────────── Query string ───────────────────────────

/** Lista separada por comas en query string (`?estado=a,b`) restringida a una enumeración. */
export function ListaQuery(etiqueta: string, valores: readonly string[]) {
  return applyDecorators(
    ApiPropertyOptional({ description: `${etiqueta}: uno o varios separados por comas (${valores.join(', ')})`, type: String }),
    Transform(({ value }) =>
      typeof value === 'string'
        ? value
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean)
        : value,
    ),
    Opcional(),
    IsArray({ message: `${etiqueta}: lista inválida` }),
    IsIn(valores as string[], { each: true, message: `${etiqueta}: valores permitidos ${valores.join(', ')}` }),
  );
}

/** Número no negativo recibido en query string. */
export function NumeroQuery(etiqueta: string, api: Api = {}) {
  return applyDecorators(
    ApiPropertyOptional({ type: Number, minimum: 0, ...api }),
    Opcional(),
    Type(() => Number),
    IsNumber({ allowNaN: false, allowInfinity: false }, { message: `${etiqueta} debe ser un número` }),
    Min(0, { message: `${etiqueta} no puede ser negativo` }),
  );
}

/** Texto libre en query string. */
export function TextoQuery(etiqueta: string, max = 100, api: Api = {}) {
  return applyDecorators(
    ApiPropertyOptional({ maxLength: max, ...api }),
    Recortar(),
    Opcional(),
    IsString({ message: `${etiqueta} debe ser un texto` }),
    MaxLength(max, { message: `${etiqueta}: máximo ${max} caracteres` }),
  );
}

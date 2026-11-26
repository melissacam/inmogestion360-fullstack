/**
 * DTO de alta/edición de inmuebles: una clase por subclase (regla 3, campos obligatorios según el tipo).
 * `InmuebleBodyPipe` elige la clase por `tipo` y aplica además la regla 2 (precio coherente con la modalidad).
 */
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsArray, IsDefined, IsIn, IsNumber, IsPositive, IsString, Matches, Min } from 'class-validator';
import {
  ACONDICIONAMIENTOS,
  EQUIPAMIENTO_VILLA,
  ESTADOS_INMUEBLE,
  MODALIDADES,
  PATRONES,
  TIPOS_INMUEBLE,
  type Acondicionamiento,
  type EquipamientoVilla,
  type EstadoInmueble,
  type Modalidad,
  type TipoInmueble,
} from '../../common/dominio.js';
import {
  Anidado,
  Anulable,
  Booleano,
  Entero,
  Enumerado,
  EnumeradoOpcional,
  IdMongo,
  IdMongoOpcional,
  ListaAnidada,
  Opcional,
  Positivo,
  TextoOpcional,
  TextoRequerido,
  UrlImagen,
} from '../../common/validacion/decoradores.js';

export class PrecioDto {
  @ApiPropertyOptional({ nullable: true, example: 125000, description: 'Obligatorio en modalidad venta o ambas; prohibido en alquiler' })
  @Anulable()
  @IsNumber({ allowNaN: false, allowInfinity: false }, { message: 'El precio de venta debe ser un número' })
  @IsPositive({ message: 'El precio de venta debe ser mayor que 0' })
  venta?: number | null;

  @ApiPropertyOptional({ nullable: true, example: 650, description: 'Obligatorio en modalidad alquiler o ambas; prohibido en venta' })
  @Anulable()
  @IsNumber({ allowNaN: false, allowInfinity: false }, { message: 'El canon de alquiler debe ser un número' })
  @IsPositive({ message: 'El canon de alquiler debe ser mayor que 0' })
  alquilerMensual?: number | null;

  @ApiPropertyOptional({ enum: ['USD'], default: 'USD' })
  @Opcional()
  @IsIn(['USD'], { message: 'La moneda debe ser USD' })
  moneda?: 'USD';
}

export class ImagenGaleriaDto {
  @UrlImagen()
  url: string;

  @TextoOpcional('La descripción de la imagen', 200, { example: 'Cocina' })
  descripcion?: string;

  @ApiPropertyOptional({ minimum: 0, default: 0 })
  @Opcional()
  @IsNumber({}, { message: 'El orden debe ser un número' })
  orden?: number;
}

/** Atributos comunes a todas las subclases. */
export abstract class InmuebleBaseDto {
  @ApiProperty({ example: 'INM-MCH-001', pattern: '^INM-[A-Z]{2,5}-\\d{3,4}$' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toUpperCase() : value))
  @IsDefined({ message: 'La referencia es obligatoria' })
  @Matches(PATRONES.referencia, { message: 'La referencia debe tener el formato INM-XXX-000 (ej. INM-MCH-001)' })
  @IsString({ message: 'La referencia debe ser un texto' })
  referencia: string;

  abstract tipo: TipoInmueble;

  @Positivo('La superficie', { example: 140 })
  superficie: number;

  @TextoRequerido('La dirección', 240, { example: 'Cdla. Las Brisas, Mz. 7 V. 3' })
  direccion: string;

  @TextoRequerido('La ciudad', 80, { example: 'Machala' })
  ciudad: string;

  @TextoRequerido('El cantón', 80, { example: 'Machala' })
  canton: string;

  @TextoRequerido('La zona', 120, { example: 'Las Brisas' })
  zona: string;

  @TextoOpcional('La descripción', 2000)
  descripcion?: string;

  @EnumeradoOpcional('El estado', ESTADOS_INMUEBLE, { default: 'disponible' })
  estado?: EstadoInmueble;

  @Enumerado('La modalidad', MODALIDADES)
  modalidad: Modalidad;

  @Anidado('El precio', () => PrecioDto)
  precio: PrecioDto;

  @UrlImagen('La imagen principal')
  imagenPrincipal: string;

  @ListaAnidada('La galería', () => ImagenGaleriaDto, 12)
  galeria?: ImagenGaleriaDto[];

  @IdMongo('El propietario')
  propietarioId: string;

  @IdMongo('La oficina responsable')
  oficinaResponsableId: string;

  @IdMongoOpcional('La oficina de custodia de llaves', { description: 'null = las llaves están en la oficina responsable' })
  oficinaLlavesId?: string | null;
}

const TipoLiteral = (tipo: TipoInmueble) =>
  function (target: object, key: string) {
    ApiProperty({ enum: [tipo], example: tipo })(target, key);
    IsIn([tipo], { message: `El tipo debe ser uno de: ${TIPOS_INMUEBLE.join(', ')}` })(target, key);
  };

export class CrearCasaDto extends InmuebleBaseDto {
  @TipoLiteral('casa') tipo: 'casa';
  @Entero('Habitaciones', 1) habitaciones: number;
  @Entero('Baños', 1) banos: number;
  @Entero('Plantas', 1) plantas: number;
  @Booleano('Garaje') garaje?: boolean;
  @Booleano('Patio') patio?: boolean;
}

export class CrearDepartamentoDto extends InmuebleBaseDto {
  @TipoLiteral('departamento') tipo: 'departamento';
  @Entero('Piso', 0) piso: number;
  @Entero('Habitaciones', 1) habitaciones: number;
  @Entero('Baños', 1) banos: number;
  @Booleano('Ascensor') ascensor?: boolean;

  @ApiPropertyOptional({ minimum: 0, default: 0 })
  @Opcional()
  @Min(0, { message: 'La alícuota no puede ser negativa' })
  @IsNumber({}, { message: 'La alícuota debe ser un número' })
  alicuota?: number;
}

export class CrearVillaDto extends InmuebleBaseDto {
  @TipoLiteral('villa') tipo: 'villa';
  @Positivo('La superficie de la parcela') superficieParcela: number;
  @TextoRequerido('La urbanización', 120) urbanizacion: string;
  @Entero('Habitaciones', 1) habitaciones: number;
  @Entero('Baños', 1) banos: number;
  @Entero('Cocinas', 1) cocinas: number;

  @ApiPropertyOptional({ enum: EQUIPAMIENTO_VILLA, isArray: true })
  @Opcional()
  @IsArray({ message: 'El equipamiento debe ser una lista' })
  @IsIn(EQUIPAMIENTO_VILLA as unknown as string[], { each: true, message: `Equipamiento inválido (${EQUIPAMIENTO_VILLA.join(', ')})` })
  equipamiento?: EquipamientoVilla[];
}

export class CrearLocalDto extends InmuebleBaseDto {
  @TipoLiteral('local') tipo: 'local';
  @Entero('Número de accesos', 1) numeroAccesos: number;
  @Enumerado('El acondicionamiento', ACONDICIONAMIENTOS) acondicionamiento: Acondicionamiento;
  @Booleano('Vitrina') vitrina?: boolean;
  @Entero('Baños', 0) banos: number;
}

export class CrearEspacioOficinaDto extends InmuebleBaseDto {
  @TipoLiteral('oficina') tipo: 'oficina';
  @Entero('Puestos de trabajo', 1) puestosTrabajo: number;
  @Entero('Salas de reunión', 0) salasReunion: number;
  @Entero('Parqueaderos', 0) parqueaderos: number;
  @Booleano('Amoblada') amoblada?: boolean;
}

export const DTO_POR_TIPO = {
  casa: CrearCasaDto,
  departamento: CrearDepartamentoDto,
  villa: CrearVillaDto,
  local: CrearLocalDto,
  oficina: CrearEspacioOficinaDto,
} as const satisfies Record<TipoInmueble, new () => InmuebleBaseDto>;

export type InmuebleBodyDto = InstanceType<(typeof DTO_POR_TIPO)[TipoInmueble]>;

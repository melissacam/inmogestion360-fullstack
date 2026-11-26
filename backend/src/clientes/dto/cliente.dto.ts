import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsIn, IsNumber, IsPositive, IsString, MaxLength, ValidateNested } from 'class-validator';
import { MODALIDADES, TIPOS_INMUEBLE, type Modalidad, type TipoInmueble } from '../../common/dominio.js';
import { PaginationQueryDto } from '../../common/paginacion.js';
import { Anulable, Cedula, Correo, Opcional, Telefono, TextoOpcional, TextoRequerido } from '../../common/validacion/decoradores.js';

export class PreferenciasDto {
  @ApiPropertyOptional({ enum: TIPOS_INMUEBLE, isArray: true })
  @Opcional()
  @IsArray({ message: 'Los tipos deben ser una lista' })
  @IsIn(TIPOS_INMUEBLE as unknown as string[], { each: true, message: `Tipo inválido (${TIPOS_INMUEBLE.join(', ')})` })
  tipos?: TipoInmueble[];

  @ApiPropertyOptional({ type: [String], example: ['Machala'] })
  @Opcional()
  @IsArray({ message: 'Las ciudades deben ser una lista' })
  @ArrayMaxSize(20, { message: 'Máximo 20 ciudades' })
  @IsString({ each: true, message: 'Cada ciudad debe ser un texto' })
  @MaxLength(80, { each: true, message: 'Ciudad: máximo 80 caracteres' })
  ciudades?: string[];

  @ApiPropertyOptional({ enum: MODALIDADES, nullable: true })
  @Anulable()
  @IsIn(MODALIDADES as unknown as string[], { message: 'La modalidad debe ser venta, alquiler o ambas' })
  modalidad?: Modalidad | null;

  @ApiPropertyOptional({ nullable: true, example: 150000 })
  @Anulable()
  @IsNumber({}, { message: 'El presupuesto debe ser un número' })
  @IsPositive({ message: 'El presupuesto debe ser mayor que 0' })
  presupuestoMax?: number | null;

  @TextoOpcional('Las notas', 500)
  notas?: string;
}

export class CrearClienteDto {
  @Cedula({ example: '0705678904' })
  cedula: string;

  @TextoRequerido('Los nombres', 80, { example: 'Luis Alberto' })
  nombres: string;

  @TextoRequerido('Los apellidos', 80, { example: 'Romero Pineda' })
  apellidos: string;

  @Telefono()
  telefono: string;

  @Correo()
  email: string;

  @ApiPropertyOptional({ type: PreferenciasDto, nullable: true })
  @Anulable()
  @ValidateNested({ message: 'Las preferencias deben ser un objeto válido' })
  @Type(() => PreferenciasDto)
  preferencias?: PreferenciasDto | null;
}

export class ActualizarClienteDto extends CrearClienteDto {}

export class ClientesQueryDto extends PaginationQueryDto {}

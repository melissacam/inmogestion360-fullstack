import { ApiPropertyOptional } from '@nestjs/swagger';
import { ESTADOS_CONTRATO, type EstadoContrato } from '../../common/dominio.js';
import { PaginationQueryDto } from '../../common/paginacion.js';
import {
  Entero,
  Fecha,
  FechaOpcional,
  IdMongo,
  IdMongoOpcional,
  ListaQuery,
  Positivo,
  TextoOpcional,
} from '../../common/validacion/decoradores.js';
import { IsDefined, IsNumber, Min } from 'class-validator';

export class CrearContratoDto {
  @IdMongo('El inmueble') inmuebleId: string;
  @IdMongo('El arrendatario') arrendatarioId: string;
  @IdMongoOpcional('La oficina', { description: 'Por defecto, la oficina responsable del inmueble' }) oficinaId?: string | null;

  @Fecha('La fecha de inicio', { example: '2026-12-01' }) fechaInicio: string;
  @Fecha('La fecha de fin', { example: '2027-11-30' }) fechaFin: string;

  @Positivo('El canon mensual', { example: 650 }) canonMensual: number;

  @ApiPropertyOptional({ example: 650, minimum: 0 })
  @IsDefined({ message: 'Campo obligatorio: la garantía' })
  @IsNumber({ allowNaN: false, allowInfinity: false }, { message: 'La garantía debe ser un número' })
  @Min(0, { message: 'La garantía no puede ser negativa' })
  garantia: number;

  @Entero('El día de vencimiento', 1, 28, { example: 5 }) diaVencimiento: number;

  @TextoOpcional('Las condiciones', 2000) condiciones?: string;
  @TextoOpcional('Las observaciones', 1000) observaciones?: string;
}

/** Sólo se edita un contrato pendiente (los activos se renuevan, finalizan o cancelan). */
export class ActualizarContratoDto extends CrearContratoDto {}

export class RenovarContratoDto {
  @Fecha('La fecha de inicio', { example: '2027-12-01' }) fechaInicio: string;
  @Fecha('La fecha de fin', { example: '2028-11-30' }) fechaFin: string;
  @Positivo('El canon mensual', { example: 680 }) canonMensual: number;
  @TextoOpcional('Las observaciones', 1000) observaciones?: string;
}

export class CerrarContratoDto {
  @TextoOpcional('El motivo', 500, { example: 'Terminación anticipada por mutuo acuerdo' }) motivo?: string;
}

export class ContratosQueryDto extends PaginationQueryDto {
  @ListaQuery('estado', ESTADOS_CONTRATO) estado?: EstadoContrato[];
  @IdMongoOpcional('inmuebleId') inmuebleId?: string;
  @IdMongoOpcional('arrendatarioId') arrendatarioId?: string;
  @IdMongoOpcional('oficinaId') oficinaId?: string;
  @FechaOpcional('venceAntesDe', { description: 'Contratos cuya fecha de fin es ≤ a esta fecha' }) venceAntesDe?: string;
}

import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn } from 'class-validator';
import { TIPOS_MOVIMIENTO_GARANTIA, type TipoMovimientoGarantia } from '../../common/dominio.js';
import { PaginationQueryDto } from '../../common/paginacion.js';
import { Enumerado, FechaOpcional, IdMongoOpcional, Opcional, Positivo, TextoOpcional } from '../../common/validacion/decoradores.js';

export class MovimientoGarantiaDto {
  @Enumerado('El tipo de movimiento', TIPOS_MOVIMIENTO_GARANTIA) tipo: TipoMovimientoGarantia;
  @Positivo('El monto', { example: 100 }) monto: number;
  @FechaOpcional('La fecha', { description: 'Por defecto, hoy' }) fecha?: string;
  @TextoOpcional('La justificación', 500, { description: 'Obligatoria en descuentos', example: 'Reparación de pintura' }) justificacion?: string;
}

export class GarantiasQueryDto extends PaginationQueryDto {
  @IdMongoOpcional('contratoId') contratoId?: string;
  @IdMongoOpcional('arrendatarioId') arrendatarioId?: string;
  @IdMongoOpcional('oficinaId') oficinaId?: string;

  @ApiPropertyOptional({ enum: ['true', 'false'], description: 'Sólo garantías con saldo por devolver' })
  @Opcional()
  @IsIn(['true', 'false'], { message: 'conSaldo debe ser true o false' })
  conSaldo?: 'true' | 'false';
}

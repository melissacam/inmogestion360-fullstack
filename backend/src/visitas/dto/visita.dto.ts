import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsInt, IsMongoId, IsNumber, IsString, Max, MaxLength, Min, ValidateIf } from 'class-validator';
import { ESTADOS_VISITA, type EstadoVisita } from '../../common/dominio.js';
import { PaginationQueryDto } from '../../common/paginacion.js';
import {
  Anulable,
  Fecha,
  FechaOpcional,
  Hora,
  IdMongo,
  ListaQuery,
  Opcional,
  Recortar,
  RequeridoSi,
  TextoOpcional,
} from '../../common/validacion/decoradores.js';

export class CrearVisitaDto {
  @IdMongo('El inmueble') inmuebleId: string;
  @IdMongo('El cliente') clienteId: string;
  @Fecha() fecha: string;
  @Hora() hora: string;
  @TextoOpcional('El comentario', 1000) comentario?: string;
}

export class ReprogramarVisitaDto {
  @Fecha('La nueva fecha') fecha: string;
  @Hora('La nueva hora') hora: string;
  @TextoOpcional('El motivo', 500) motivo?: string;
}

export class CancelarVisitaDto {
  @TextoOpcional('El motivo', 500) motivo?: string;
}

/**
 * Cierre de una visita: realizada (impresión del cliente OBLIGATORIA + calificación 1–5 opcional)
 * o cancelada (el comentario se toma como motivo, opcional).
 */
export class EstadoVisitaDto {
  @ApiProperty({ enum: ['realizada', 'cancelada'] })
  @IsIn(['realizada', 'cancelada'], { message: 'El estado solo puede cambiarse a "realizada" o "cancelada"' })
  estado: 'realizada' | 'cancelada';

  @ApiPropertyOptional({ maxLength: 1000, description: 'Obligatorio al marcar como realizada (impresión del cliente)' })
  @MaxLength(1000, { message: 'Máximo 1000 caracteres' })
  @IsString({ message: 'El comentario debe ser un texto' })
  @RequeridoSi<EstadoVisitaDto>((o) => o.estado === 'realizada', 'La impresión del cliente es obligatoria para marcar la visita como realizada')
  @ValidateIf((o: EstadoVisitaDto, v) => o.estado === 'realizada' || v !== undefined)
  @Recortar()
  comentario?: string;

  @ApiPropertyOptional({ minimum: 1, maximum: 5, nullable: true })
  @Anulable()
  @IsNumber({}, { message: 'La calificación debe ser un número' })
  @IsInt({ message: 'La calificación debe ser entera' })
  @Min(1, { message: 'Mínimo 1' })
  @Max(5, { message: 'Máximo 5' })
  calificacion?: number | null;
}

export class VisitasQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional() @Opcional() @IsMongoId({ message: 'inmuebleId: identificador inválido' }) inmuebleId?: string;
  @ApiPropertyOptional() @Opcional() @IsMongoId({ message: 'clienteId: identificador inválido' }) clienteId?: string;
  @ListaQuery('Estado', ESTADOS_VISITA) estado?: EstadoVisita[];
  @FechaOpcional('"desde"') desde?: string;
  @FechaOpcional('"hasta"') hasta?: string;
}

/**
 * Con `hora` → comprueba esa franja. Sin `hora` → devuelve TODAS las franjas del día
 * (libres / ocupadas / pasadas) para el selector del formulario.
 */
export class DisponibilidadQueryDto {
  @IdMongo('El inmueble') inmuebleId: string;
  @Fecha() fecha: string;

  @ApiPropertyOptional({ example: '10:30' })
  @Opcional()
  @Hora()
  hora?: string;

  @ApiPropertyOptional({ description: 'Al reprogramar, la visita propia no cuenta como conflicto' })
  @Opcional()
  @IsMongoId({ message: 'excluirVisitaId: identificador inválido' })
  excluirVisitaId?: string;

  @ApiPropertyOptional()
  @Opcional()
  @IsMongoId({ message: 'clienteId: identificador inválido' })
  clienteId?: string;
}

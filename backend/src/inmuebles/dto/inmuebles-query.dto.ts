import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsMongoId } from 'class-validator';
import { EQUIPAMIENTO_VILLA, ESTADOS_INMUEBLE, MODALIDADES, TIPOS_INMUEBLE, type EquipamientoVilla, type EstadoInmueble, type Modalidad, type TipoInmueble } from '../../common/dominio.js';
import { PaginationQueryDto } from '../../common/paginacion.js';
import { ListaQuery, NumeroQuery, Opcional, TextoQuery } from '../../common/validacion/decoradores.js';

/**
 * Filtros del catálogo (RF-03/RF-07) + paginación del servidor.
 * `sort`: referencia, precioVenta, precioAlquiler, superficie, ciudad, estado, tipo, createdAt, updatedAt
 * (al ordenar por un precio, los inmuebles sin ese precio van siempre al final).
 */
export class InmueblesQueryDto extends PaginationQueryDto {
  @TextoQuery('La ciudad', 80) ciudad?: string;
  @TextoQuery('El cantón', 80) canton?: string;
  @TextoQuery('La zona', 120) zona?: string;

  @ListaQuery('Tipo', TIPOS_INMUEBLE) tipo?: TipoInmueble[];

  @ListaQuery('Modalidad', MODALIDADES)
  modalidad?: Modalidad[];

  @ListaQuery('Estado', ESTADOS_INMUEBLE) estado?: EstadoInmueble[];

  @ApiPropertyOptional({ enum: ['venta', 'alquiler'], description: 'Sobre qué precio aplica el rango (por defecto, cualquiera)' })
  @Opcional()
  @IsIn(['venta', 'alquiler'], { message: 'operacion debe ser venta o alquiler' })
  operacion?: 'venta' | 'alquiler';

  @NumeroQuery('precioMin') precioMin?: number;
  @NumeroQuery('precioMax') precioMax?: number;
  @NumeroQuery('supMin') supMin?: number;
  @NumeroQuery('supMax') supMax?: number;
  @NumeroQuery('habitacionesMin') habitacionesMin?: number;

  @ListaQuery('Equipamiento', EQUIPAMIENTO_VILLA) equipamiento?: EquipamientoVilla[];

  @ApiPropertyOptional({ description: 'Sólo los inmuebles de este propietario' })
  @Opcional()
  @IsMongoId({ message: 'propietarioId: identificador inválido' })
  propietarioId?: string;

  @ApiPropertyOptional({ description: 'Sólo los inmuebles de esta oficina responsable' })
  @Opcional()
  @IsMongoId({ message: 'oficinaId: identificador inválido' })
  oficinaId?: string;
}

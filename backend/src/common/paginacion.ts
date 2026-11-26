import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsString, Matches, Max, Min } from 'class-validator';
import type { Model, PopulateOptions, SortOrder } from 'mongoose';
import { solicitudInvalida } from './errores.js';
import { Opcional, TextoQuery } from './validacion/decoradores.js';

export const LIMITE_MAXIMO = 100;

/**
 * Query común de todos los listados: `?page=1&limit=10&sort=campo:asc,otro:desc&q=texto`.
 * Cada recurso la extiende con sus filtros propios.
 */
export class PaginationQueryDto {
  @ApiPropertyOptional({ default: 1, minimum: 1, description: 'Página (desde 1)' })
  @Opcional()
  @Type(() => Number)
  @IsInt({ message: 'page debe ser un número entero' })
  @Min(1, { message: 'page: mínimo 1' })
  page: number = 1;

  @ApiPropertyOptional({ default: 10, minimum: 1, maximum: LIMITE_MAXIMO, description: 'Elementos por página' })
  @Opcional()
  @Type(() => Number)
  @IsInt({ message: 'limit debe ser un número entero' })
  @Min(1, { message: 'limit: mínimo 1' })
  @Max(LIMITE_MAXIMO, { message: `limit: máximo ${LIMITE_MAXIMO}` })
  limit: number = 10;

  @ApiPropertyOptional({ example: 'createdAt:desc', description: 'Orden: `campo:asc|desc`, varios separados por comas' })
  @Opcional()
  @IsString({ message: 'sort debe ser un texto' })
  @Matches(/^[\w.]+:(asc|desc)(,[\w.]+:(asc|desc))*$/, { message: 'sort debe tener el formato campo:asc o campo:desc (varios separados por comas)' })
  sort?: string;

  @TextoQuery('La búsqueda (q)', 100, { description: 'Búsqueda libre en los campos de texto del recurso' })
  q?: string;
}

export class MetaPagina {
  @ApiProperty({ example: 1 }) page: number;
  @ApiProperty({ example: 10 }) limit: number;
  @ApiProperty({ example: 25 }) total: number;
  @ApiProperty({ example: 3 }) totalPages: number;
}

/** Respuesta paginada `{ data, meta }`. El interceptor de respuesta la envía tal cual. */
export class Pagina<T> {
  readonly meta: MetaPagina;
  constructor(
    readonly data: T[],
    total: number,
    page: number,
    limit: number,
  ) {
    this.meta = { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) };
  }
}

export type Orden = Record<string, SortOrder>;

/**
 * Traduce `sort=campo:asc,otro:desc` a un orden de Mongo, aceptando sólo los campos permitidos.
 * `permitidos` mapea el nombre público al campo (o campos) reales: `{ precioVenta: 'precio.venta', fecha: ['fecha', 'hora'] }`.
 */
export function construirOrden(sort: string | undefined, permitidos: Record<string, string | string[]>, defecto: Orden): Orden {
  if (!sort) return defecto;
  const orden: Orden = {};
  for (const parte of sort.split(',')) {
    const [campo, dir] = parte.split(':');
    const destino = permitidos[campo];
    if (!destino) {
      throw solicitudInvalida('Los datos enviados no son válidos', [
        { campo: 'sort', mensaje: `No se puede ordenar por "${campo}". Campos permitidos: ${Object.keys(permitidos).join(', ')}` },
      ]);
    }
    for (const real of [destino].flat()) orden[real] = dir === 'desc' ? -1 : 1;
  }
  // Desempate estable por _id para que las páginas no se solapen.
  if (!('_id' in orden)) orden._id = 1;
  return orden;
}

interface OpcionesPaginar {
  orden: Orden;
  populate?: PopulateOptions | PopulateOptions[];
  select?: string;
}

/** `find` paginado + `countDocuments` en paralelo. Devuelve objetos planos (lean) con virtuals poblados si se piden. */
export async function paginar<T>(
  modelo: Model<T>,
  filtro: Record<string, unknown>,
  q: Pick<PaginationQueryDto, 'page' | 'limit'>,
  opciones: OpcionesPaginar,
): Promise<Pagina<unknown>> {
  let consulta = modelo
    .find(filtro)
    .sort(opciones.orden)
    .skip((q.page - 1) * q.limit)
    .limit(q.limit);
  if (opciones.select) consulta = consulta.select(opciones.select);
  if (opciones.populate) consulta = consulta.populate(opciones.populate);
  const [data, total] = await Promise.all([consulta.lean({ virtuals: false }), modelo.countDocuments(filtro)]);
  return new Pagina(data as unknown[], total, q.page, q.limit);
}

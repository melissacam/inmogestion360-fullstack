import { applyDecorators, type Type } from '@nestjs/common';
import { ApiExtraModels, ApiProperty, ApiPropertyOptional, ApiResponse, getSchemaPath } from '@nestjs/swagger';
import { MetaPagina } from './paginacion.js';

/** Esquema documentado del cuerpo de error común. */
export class ErrorRespuestaDto {
  @ApiProperty({ example: 409 }) statusCode: number;
  @ApiProperty({ example: 'Conflict' }) error: string;
  @ApiProperty({ example: 'INTEGRITY', description: 'Código estable para el cliente' }) code: string;
  @ApiProperty({ example: 'No se puede eliminar la oficina OF-MCH: tiene 5 inmueble(s) asociado(s)' }) message: string;
  @ApiPropertyOptional({ description: 'Detalle: errores por campo `[{ campo, mensaje }]` u objeto con contexto' }) details?: unknown;
  @ApiProperty({ example: '/api/v1/oficinas/665f1c2b9a1e4b0012345678' }) path: string;
  @ApiProperty({ example: '2026-11-25T15:04:05.000Z' }) timestamp: string;
}

const DESCRIPCIONES: Record<number, string> = {
  400: 'Datos inválidos (validación de DTO, id mal formado o referencia inexistente)',
  401: 'No autenticado (falta el token Bearer o es inválido)',
  403: 'Sin permiso para el recurso o la acción',
  404: 'Recurso no encontrado',
  409: 'Conflicto con el estado actual (duplicado, integridad, agenda o estado)',
  413: 'Archivo demasiado grande',
  429: 'Demasiadas solicitudes',
};

/** Documenta las respuestas de error indicadas con el esquema común. */
export function ApiErrores(...estados: number[]) {
  return applyDecorators(
    ApiExtraModels(ErrorRespuestaDto),
    ...estados.map((status) =>
      ApiResponse({ status, description: DESCRIPCIONES[status] ?? 'Error', schema: { $ref: getSchemaPath(ErrorRespuestaDto) } }),
    ),
  );
}

/** Respuesta `{ data: Modelo }`. */
export function ApiDatos(modelo: Type<unknown>, status = 200, descripcion = 'Operación correcta') {
  return applyDecorators(
    ApiExtraModels(modelo),
    ApiResponse({
      status,
      description: descripcion,
      schema: { type: 'object', properties: { data: { $ref: getSchemaPath(modelo) } } },
    }),
  );
}

/** Respuesta `{ data: Modelo[], meta: { page, limit, total, totalPages } }`. */
export function ApiPaginado(modelo: Type<unknown>, descripcion = 'Página de resultados') {
  return applyDecorators(
    ApiExtraModels(modelo, MetaPagina),
    ApiResponse({
      status: 200,
      description: descripcion,
      schema: {
        type: 'object',
        properties: {
          data: { type: 'array', items: { $ref: getSchemaPath(modelo) } },
          meta: { $ref: getSchemaPath(MetaPagina) },
        },
      },
    }),
  );
}

/** Respuesta `{ data: <objeto libre> }` para resultados calculados (estadísticas, disponibilidad…). */
export function ApiDatosLibres(descripcion: string, ejemplo?: unknown) {
  return ApiResponse({
    status: 200,
    description: descripcion,
    schema: { type: 'object', properties: { data: { type: 'object', ...(ejemplo ? { example: ejemplo } : {}) } } },
  });
}

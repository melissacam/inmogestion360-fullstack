import { Module } from '@nestjs/common';
import { APP_FILTER, APP_INTERCEPTOR, APP_PIPE } from '@nestjs/core';
import { HttpExceptionFilter } from './filtros/http-exception.filter.js';
import { RespuestaInterceptor } from './interceptores/respuesta.interceptor.js';
import { crearValidationPipe } from './validacion/errores-validacion.js';

/**
 * Infraestructura transversal de la API, registrada como proveedores globales
 * (así también la ven las pruebas e2e, que no ejecutan `main.ts`):
 * - `ValidationPipe` (whitelist, forbidNonWhitelisted, transform, mensajes en español por campo)
 * - filtro de errores `{ statusCode, error, code, message, details?, path, timestamp }`
 * - interceptor de respuesta `{ data }` / `{ data, meta }`
 */
@Module({
  providers: [
    { provide: APP_PIPE, useFactory: crearValidationPipe },
    { provide: APP_FILTER, useClass: HttpExceptionFilter },
    { provide: APP_INTERCEPTOR, useClass: RespuestaInterceptor },
  ],
})
export class CommonModule {}

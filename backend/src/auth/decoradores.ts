import { applyDecorators, createParamDecorator, SetMetadata, type ExecutionContext } from '@nestjs/common';
import { ApiBearerAuth } from '@nestjs/swagger';
import type { Request } from 'express';
import { ApiErrores } from '../common/swagger.js';
import type { Rol, UsuarioAutenticado } from './roles.js';

export const ES_PUBLICO = 'auth:publico';
export const ROLES_PERMITIDOS = 'auth:roles';

/**
 * Ruta accesible sin token (login, salud, catálogo público). Si se envía un token válido,
 * igualmente se identifica al usuario (`@UsuarioActual()` puede ser `null`).
 */
export const Public = () => SetMetadata(ES_PUBLICO, true);

/**
 * Roles que pueden usar la ruta (aplicado por `RolesGuard`, global). Documenta además en Swagger
 * el candado Bearer y las respuestas 401/403. Se usa en el controlador (todas sus rutas) o en cada método.
 */
export const Roles = (...roles: readonly Rol[]) =>
  applyDecorators(SetMetadata(ROLES_PERMITIDOS, roles), ApiBearerAuth('bearer'), ApiErrores(401, 403));

/** Usuario del token (`null` en rutas públicas sin token). */
export const UsuarioActual = createParamDecorator(
  (_dato: unknown, ctx: ExecutionContext): UsuarioAutenticado | null =>
    (ctx.switchToHttp().getRequest<Request & { user?: UsuarioAutenticado }>().user ?? null),
);

/**
 * Cambia los roles de UN método cuando el controlador ya declara `@Roles()` (el candado y los 401/403
 * de Swagger ya vienen del controlador; repetir `@Roles` los duplicaría).
 */
export const RolesMetodo = (...roles: readonly Rol[]) => SetMetadata(ROLES_PERMITIDOS, roles);

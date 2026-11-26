import { Injectable, type CanActivate, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuthGuard } from '@nestjs/passport';
import { ThrottlerGuard, type ThrottlerLimitDetail } from '@nestjs/throttler';
import type { Request } from 'express';
import { errorHttp, prohibido } from '../common/errores.js';
import { ES_PUBLICO, ROLES_PERMITIDOS } from './decoradores.js';
import { ETIQUETA_ROL, PERSONAL, type Rol, type UsuarioAutenticado } from './roles.js';

const esPublica = (reflector: Reflector, ctx: ExecutionContext) =>
  reflector.getAllAndOverride<boolean>(ES_PUBLICO, [ctx.getHandler(), ctx.getClass()]) === true;

/**
 * Guard global de autenticación: toda ruta exige `Authorization: Bearer <jwt>` salvo las marcadas con `@Public()`.
 * En rutas públicas el token es opcional: si llega y es válido se identifica al usuario; si no, se trata como anónimo.
 */
@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {
  constructor(private readonly reflector: Reflector) {
    super();
  }

  override async canActivate(ctx: ExecutionContext): Promise<boolean> {
    if (!esPublica(this.reflector, ctx)) return (await super.canActivate(ctx)) as boolean;
    const req = ctx.switchToHttp().getRequest<Request>();
    if (!req.headers.authorization) return true;
    try {
      await super.canActivate(ctx);
    } catch {
      // Token inválido o caducado en una ruta pública → anónimo.
    }
    return true;
  }

  override handleRequest<T = UsuarioAutenticado>(err: unknown, user: T | false, info: unknown, ctx: ExecutionContext): T {
    if (user) return user;
    if (esPublica(this.reflector, ctx)) return null as T;
    if (err) throw err;
    const motivo = (info as { name?: string } | undefined)?.name;
    const mensaje =
      motivo === 'TokenExpiredError'
        ? 'La sesión expiró: inicie sesión de nuevo'
        : motivo === 'JsonWebTokenError'
          ? 'Token de acceso inválido: inicie sesión de nuevo'
          : ctx.switchToHttp().getRequest<Request>().headers.authorization
            ? 'Sesión no válida: el usuario no existe o está desactivado'
            : 'No autenticado: inicie sesión para continuar';
    throw errorHttp(401, 'UNAUTHORIZED', mensaje);
  }
}

/**
 * Guard global de autorización por rol (`@Roles()`), aplicado después de `JwtAuthGuard`.
 * Sin `@Roles()` explícito, una ruta protegida queda reservada al personal (admin y agente):
 * así un arrendatario nunca accede por omisión a un recurso nuevo.
 */
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(ctx: ExecutionContext): boolean {
    if (esPublica(this.reflector, ctx)) return true;
    const roles = this.reflector.getAllAndOverride<readonly Rol[] | undefined>(ROLES_PERMITIDOS, [ctx.getHandler(), ctx.getClass()]) ?? PERSONAL;
    const usuario = ctx.switchToHttp().getRequest<Request & { user?: UsuarioAutenticado }>().user;
    if (usuario && roles.includes(usuario.rol)) return true;
    throw prohibido(
      `Su rol (${usuario ? ETIQUETA_ROL[usuario.rol].toLowerCase() : 'anónimo'}) no tiene permiso para esta acción`,
      { rol: usuario?.rol ?? null, permitidos: roles },
    );
  }
}

/**
 * Límite de intentos de inicio de sesión (`@nestjs/throttler`): 5 por minuto por IP y correo.
 * Contar por correo además de por IP frena la fuerza bruta contra una cuenta sin bloquear
 * a varios usuarios que comparten red (p. ej. el aula en la sustentación).
 */
@Injectable()
export class LoginThrottlerGuard extends ThrottlerGuard {
  protected override async getTracker(req: Record<string, unknown>): Promise<string> {
    const email = typeof (req.body as { email?: unknown } | undefined)?.email === 'string' ? (req.body as { email: string }).email : '';
    return `${String(req.ip)}|${email.trim().toLowerCase()}`;
  }

  protected override async throwThrottlingException(_ctx: ExecutionContext, detalle: ThrottlerLimitDetail): Promise<void> {
    const segundos = Math.max(1, Math.ceil(detalle.timeToBlockExpire || detalle.timeToExpire));
    throw errorHttp(429, 'TOO_MANY_REQUESTS', `Demasiados intentos de inicio de sesión. Espere ${segundos} s e inténtelo de nuevo`, {
      limite: detalle.limit,
      ventanaSegundos: Math.round(detalle.ttl / 1000),
      reintentarEn: segundos,
    });
  }
}

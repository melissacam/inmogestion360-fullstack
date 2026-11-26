import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import type { VariablesEntorno } from '../config/entorno.js';
import { UsuariosService } from '../usuarios/usuarios.service.js';
import type { JwtPayload, UsuarioAutenticado } from './roles.js';

/**
 * Valida el Bearer JWT (firma HS256 y expiración) y recarga al usuario desde la BD:
 * un usuario desactivado o eliminado deja de tener acceso aunque su token no haya expirado,
 * y un cambio de rol u oficina se aplica en la siguiente petición.
 */
@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy, 'jwt') {
  constructor(
    config: ConfigService<VariablesEntorno, true>,
    private readonly usuarios: UsuariosService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: config.get('JWT_SECRET', { infer: true }),
      algorithms: ['HS256'],
    });
  }

  async validate(payload: JwtPayload): Promise<UsuarioAutenticado | false> {
    const u = await this.usuarios.buscarActivo(payload.sub);
    if (!u) return false;
    return {
      sub: String(u._id),
      email: u.email,
      nombres: u.nombres,
      rol: u.rol,
      ...(u.oficinaId ? { oficinaId: String(u.oficinaId) } : {}),
      ...(u.arrendatarioId ? { arrendatarioId: String(u.arrendatarioId) } : {}),
    };
  }
}

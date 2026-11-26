import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import bcrypt from 'bcrypt';
import { errorHttp, solicitudInvalida } from '../common/errores.js';
import { BCRYPT_COSTE, UsuariosService } from '../usuarios/usuarios.service.js';
import type { UsuarioDoc } from '../usuarios/usuario.schema.js';
import type { CambiarPasswordDto, LoginDto } from './dto/auth.dto.js';
import type { JwtPayload, UsuarioAutenticado } from './roles.js';

/** Mensaje único para correo inexistente, contraseña errónea o usuario desactivado (no revela si el correo existe). */
const CREDENCIALES_INVALIDAS = 'Credenciales inválidas';

@Injectable()
export class AuthService {
  /** Hash de relleno: si el correo no existe se compara igualmente, para que el tiempo de respuesta no lo delate. */
  private readonly hashRelleno = bcrypt.hash('relleno-sin-uso', BCRYPT_COSTE);

  constructor(
    private readonly usuarios: UsuariosService,
    private readonly jwt: JwtService,
  ) {}

  async login({ email, password }: LoginDto) {
    const usuario = await this.usuarios.buscarParaLogin(email);
    const valida = await bcrypt.compare(password, usuario?.passwordHash ?? (await this.hashRelleno));
    if (!usuario || !valida || !usuario.activo) throw errorHttp(401, 'UNAUTHORIZED', CREDENCIALES_INVALIDAS);

    const payload: JwtPayload = {
      sub: String(usuario._id),
      rol: usuario.rol,
      ...(usuario.oficinaId ? { oficinaId: String(usuario.oficinaId) } : {}),
      ...(usuario.arrendatarioId ? { arrendatarioId: String(usuario.arrendatarioId) } : {}),
    };
    const accessToken = await this.jwt.signAsync(payload);
    const { exp } = this.jwt.decode<{ exp: number }>(accessToken);
    await this.usuarios.registrarAcceso(usuario);
    return {
      accessToken,
      tokenType: 'Bearer' as const,
      expiraEn: new Date(exp * 1000).toISOString(),
      usuario: await this.perfil(String(usuario._id)),
    };
  }

  async perfil(id: string) {
    return this.aPerfil(await this.usuarios.perfil(id));
  }

  async cambiarPassword(actual: UsuarioAutenticado, { actual: anterior, nueva }: CambiarPasswordDto) {
    const usuario = await this.usuarios.buscarParaLogin(actual.email);
    if (!usuario || !(await bcrypt.compare(anterior, usuario.passwordHash))) {
      throw solicitudInvalida('Los datos enviados no son válidos', [{ campo: 'actual', mensaje: 'La contraseña actual no es correcta' }]);
    }
    if (anterior === nueva) {
      throw solicitudInvalida('Los datos enviados no son válidos', [{ campo: 'nueva', mensaje: 'La nueva contraseña debe ser distinta de la actual' }]);
    }
    await this.usuarios.cambiarPassword(actual.sub, nueva);
    return { cambiada: true };
  }

  private aPerfil(u: UsuarioDoc) {
    const j = u.toJSON() as unknown as Record<string, unknown>;
    return {
      _id: j._id,
      email: j.email,
      nombres: j.nombres,
      rol: j.rol,
      oficinaId: j.oficinaId ?? null,
      oficina: j.oficina ?? null,
      arrendatarioId: j.arrendatarioId ?? null,
      ultimoAcceso: j.ultimoAcceso ?? null,
    };
  }
}

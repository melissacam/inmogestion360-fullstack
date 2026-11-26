import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import bcrypt from 'bcrypt';
import type { Model } from 'mongoose';
import type { Rol, UsuarioAutenticado } from '../auth/roles.js';
import { conflicto, solicitudInvalida } from '../common/errores.js';
import { asegurarUnico, obtenerOFallar } from '../common/mongo.js';
import { construirOrden, paginar } from '../common/paginacion.js';
import { busquedaLibre } from '../common/utils/texto.js';
import { Oficina } from '../oficinas/oficina.schema.js';
import type { ActualizarUsuarioDto, CrearUsuarioDto, UsuariosQueryDto } from './dto/usuario.dto.js';
import { Usuario, type UsuarioDoc } from './usuario.schema.js';

/** Coste de bcrypt (≥ 10 pedido por el enunciado; 12 ≈ 250 ms por hash). */
export const BCRYPT_COSTE = 12;

const POBLAR_OFICINA = { path: 'oficina', select: 'codigo nombre ciudad' };
const ORDEN_PERMITIDO = { email: 'email', nombres: 'nombres', rol: 'rol', ultimoAcceso: 'ultimoAcceso', createdAt: 'createdAt' };

interface Vinculos {
  rol: Rol;
  oficinaId?: string | null;
  arrendatarioId?: string | null;
}

@Injectable()
export class UsuariosService {
  constructor(
    @InjectModel(Usuario.name) private readonly usuarios: Model<Usuario>,
    @InjectModel(Oficina.name) private readonly oficinas: Model<Oficina>,
  ) {}

  static hash(password: string) {
    return bcrypt.hash(password, BCRYPT_COSTE);
  }

  listar(q: UsuariosQueryDto) {
    const filtro: Record<string, unknown> = { ...busquedaLibre(q.q, ['email', 'nombres']) };
    if (q.rol) filtro.rol = q.rol;
    if (q.activo) filtro.activo = q.activo === 'true';
    return paginar(this.usuarios, filtro, q, {
      orden: construirOrden(q.sort, ORDEN_PERMITIDO, { rol: 1, email: 1 }),
      populate: POBLAR_OFICINA,
    });
  }

  obtener(id: string) {
    return obtenerOFallar(this.usuarios, id, 'Usuario');
  }

  async crear(datos: CrearUsuarioDto) {
    await asegurarUnico(this.usuarios, 'email', datos.email, 'el correo');
    const vinculos = await this.validarVinculos(datos);
    const { password, ...resto } = datos;
    const usuario = await this.usuarios.create({ ...resto, ...vinculos, passwordHash: await UsuariosService.hash(password) });
    return usuario.toJSON();
  }

  async actualizar(id: string, datos: ActualizarUsuarioDto, actual: UsuarioAutenticado) {
    const usuario = await obtenerOFallar(this.usuarios, id, 'Usuario');
    if (datos.email) await asegurarUnico(this.usuarios, 'email', datos.email, 'el correo', id);

    const rol = datos.rol ?? usuario.rol;
    const pierdeAdmin = usuario.rol === 'admin' && (rol !== 'admin' || datos.activo === false);
    if (pierdeAdmin && id === actual.sub) {
      throw conflicto('No puede desactivar su propio usuario ni quitarse el rol de administrador', undefined, 'INVALID_STATE');
    }
    if (pierdeAdmin) await this.asegurarOtroAdmin(id, 'desactivar o cambiar de rol');
    if (datos.activo === false && id === actual.sub) {
      throw conflicto('No puede desactivar su propio usuario', undefined, 'INVALID_STATE');
    }

    const vinculos = await this.validarVinculos({
      rol,
      oficinaId: datos.oficinaId !== undefined ? datos.oficinaId : usuario.oficinaId && String(usuario.oficinaId),
      arrendatarioId: datos.arrendatarioId !== undefined ? datos.arrendatarioId : usuario.arrendatarioId && String(usuario.arrendatarioId),
    });
    // Sólo los campos enviados (la instancia del DTO declara el resto como undefined).
    const { password, ...resto } = datos;
    const enviados = Object.fromEntries(Object.entries(resto).filter(([, v]) => v !== undefined));
    usuario.set({ ...enviados, ...vinculos });
    if (password) usuario.passwordHash = await UsuariosService.hash(password);
    await usuario.save();
    return usuario.toJSON();
  }

  async eliminar(id: string, actual: UsuarioAutenticado) {
    if (id === actual.sub) throw conflicto('No puede eliminar su propio usuario', undefined, 'INVALID_STATE');
    const usuario = await obtenerOFallar(this.usuarios, id, 'Usuario');
    if (usuario.rol === 'admin' && usuario.activo) await this.asegurarOtroAdmin(id, 'eliminar');
    await usuario.deleteOne();
    return { _id: usuario._id, email: usuario.email };
  }

  // ── Usado por AuthService ──

  /** Incluye `passwordHash` (sólo para verificar credenciales). */
  buscarParaLogin(email: string) {
    return this.usuarios.findOne({ email: email.trim().toLowerCase() }).select('+passwordHash');
  }

  buscarActivo(id: string) {
    return this.usuarios.findOne({ _id: id, activo: true }).lean();
  }

  async perfil(id: string) {
    return (await obtenerOFallar(this.usuarios, id, 'Usuario')).populate(POBLAR_OFICINA);
  }

  async registrarAcceso(usuario: UsuarioDoc) {
    await this.usuarios.updateOne({ _id: usuario._id }, { ultimoAcceso: new Date() });
  }

  async cambiarPassword(id: string, nueva: string) {
    await this.usuarios.updateOne({ _id: id }, { passwordHash: await UsuariosService.hash(nueva) });
  }

  // ── Reglas ──

  /** Regla: siempre debe quedar al menos un administrador activo. */
  private async asegurarOtroAdmin(excluirId: string, accion: string) {
    const otros = await this.usuarios.countDocuments({ rol: 'admin', activo: true, _id: { $ne: excluirId } });
    if (otros === 0) throw conflicto(`No se puede ${accion} al último administrador activo`, undefined, 'INVALID_STATE');
  }

  /** Agente → oficina obligatoria y existente; arrendatarioId sólo para el rol arrendatario. */
  private async validarVinculos({ rol, oficinaId, arrendatarioId }: Vinculos) {
    if (rol === 'agente' && !oficinaId) {
      throw solicitudInvalida('Los datos enviados no son válidos', [{ campo: 'oficinaId', mensaje: 'Campo obligatorio: la oficina del agente' }]);
    }
    if (oficinaId && !(await this.oficinas.exists({ _id: oficinaId }))) {
      throw solicitudInvalida('La oficina indicada no existe', { campo: 'oficinaId', valor: oficinaId }, 'REFERENCE_NOT_FOUND');
    }
    if (rol !== 'arrendatario' && arrendatarioId) {
      throw solicitudInvalida('Los datos enviados no son válidos', [
        { campo: 'arrendatarioId', mensaje: 'Sólo un usuario con rol arrendatario puede vincularse a un arrendatario' },
      ]);
    }
    return {
      oficinaId: rol === 'arrendatario' ? null : (oficinaId ?? null),
      arrendatarioId: rol === 'arrendatario' ? (arrendatarioId ?? null) : null,
    };
  }
}

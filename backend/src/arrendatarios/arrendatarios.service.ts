import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Types, type Model } from 'mongoose';
import { asegurarAccesoArrendatario } from '../auth/alcance.js';
import type { UsuarioAutenticado } from '../auth/roles.js';
import { conflicto, prohibido } from '../common/errores.js';
import { asegurarUnico, obtenerOFallar } from '../common/mongo.js';
import { construirOrden, paginar } from '../common/paginacion.js';
import { busquedaLibre } from '../common/utils/texto.js';
import { Contrato } from '../contratos/contrato.schema.js';
import { Garantia } from '../garantias/garantia.schema.js';
import { conEstado } from '../pagos/cuotas.js';
import { Pago } from '../pagos/pago.schema.js';
import { Arrendatario } from './arrendatario.schema.js';
import type { ActualizarArrendatarioDto, ArrendatariosQueryDto, CrearArrendatarioDto } from './dto/arrendatario.dto.js';

const ORDEN = { apellidos: ['apellidos', 'nombres'], identificacion: 'identificacion', estado: 'estado', createdAt: 'createdAt' };

@Injectable()
export class ArrendatariosService {
  constructor(
    @InjectModel(Arrendatario.name) private readonly arrendatarios: Model<Arrendatario>,
    @InjectModel(Contrato.name) private readonly contratos: Model<Contrato>,
    @InjectModel(Pago.name) private readonly pagos: Model<Pago>,
    @InjectModel(Garantia.name) private readonly garantias: Model<Garantia>,
  ) {}

  listar(q: ArrendatariosQueryDto) {
    const filtro: Record<string, unknown> = { ...(busquedaLibre(q.q, ['identificacion', 'nombres', 'apellidos', 'email', 'telefono']) ?? {}) };
    if (q.estado) filtro.estado = q.estado;
    return paginar(this.arrendatarios, filtro, q, { orden: construirOrden(q.sort, ORDEN, { apellidos: 1, nombres: 1 }) });
  }

  obtener(id: string) {
    return obtenerOFallar(this.arrendatarios, id, 'Arrendatario');
  }

  async crear(datos: CrearArrendatarioDto) {
    await asegurarUnico(this.arrendatarios, 'identificacion', datos.identificacion.toUpperCase(), 'la identificación');
    return this.arrendatarios.create(datos);
  }

  async actualizar(id: string, datos: ActualizarArrendatarioDto) {
    const a = await obtenerOFallar(this.arrendatarios, id, 'Arrendatario');
    await asegurarUnico(this.arrendatarios, 'identificacion', datos.identificacion.toUpperCase(), 'la identificación', id);
    a.set({ direccion: '', ocupacion: '', referencias: [], ...datos });
    return a.save();
  }

  async eliminar(id: string) {
    const a = await obtenerOFallar(this.arrendatarios, id, 'Arrendatario');
    const n = await this.contratos.countDocuments({ arrendatarioId: a._id });
    if (n > 0) throw conflicto(`No se puede eliminar a ${a.nombres} ${a.apellidos}: tiene ${n} contrato(s). Márquelo como inactivo.`, { contratos: n }, 'INTEGRITY');
    await a.deleteOne();
    return { _id: a._id, identificacion: a.identificacion };
  }

  /** Ficha + historial de contratos, pagos (con estado efectivo) y garantías. */
  async historial(id: string, usuario: UsuarioAutenticado) {
    asegurarAccesoArrendatario(usuario, id);
    const arrendatario = await obtenerOFallar(this.arrendatarios, id, 'Arrendatario');
    const _id = new Types.ObjectId(id);
    const [contratos, pagos, garantias] = await Promise.all([
      this.contratos
        .find({ arrendatarioId: _id })
        .sort({ fechaInicio: -1 })
        .populate({ path: 'inmueble', select: 'referencia tipo direccion ciudad' })
        .populate({ path: 'oficina', select: 'codigo nombre' })
        .lean({ virtuals: true }),
      this.pagos.find({ arrendatarioId: _id }).sort({ fechaVencimiento: -1 }).populate({ path: 'contrato', select: 'codigo' }).lean({ virtuals: true }),
      this.garantias.find({ arrendatarioId: _id }).populate({ path: 'contrato', select: 'codigo estado' }).lean({ virtuals: true }),
    ]);
    const cuotas = pagos.map((p) => conEstado(p));
    const resumen = {
      contratosActivos: contratos.filter((c) => c.estado === 'activo').length,
      totalPagado: cuotas.reduce((s, p) => s + p.pagado, 0),
      saldoPendiente: cuotas.reduce((s, p) => s + p.saldo, 0),
      cuotasVencidas: cuotas.filter((p) => p.estado === 'vencido').length,
      garantiaPorDevolver: garantias.reduce((s, g) => s + g.saldo, 0),
    };
    return { arrendatario, resumen, contratos, pagos: cuotas, garantias };
  }

  /** Historial del arrendatario del token (portal). */
  propio(usuario: UsuarioAutenticado) {
    if (!usuario.arrendatarioId) throw prohibido('Su usuario no está vinculado a ningún arrendatario');
    return this.historial(usuario.arrendatarioId, usuario);
  }
}

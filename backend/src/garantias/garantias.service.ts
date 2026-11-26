import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Types, type Model } from 'mongoose';
import { asegurarAccesoArrendatario, filtroPorArrendatario } from '../auth/alcance.js';
import type { UsuarioAutenticado } from '../auth/roles.js';
import { solicitudInvalida } from '../common/errores.js';
import { obtenerOFallar } from '../common/mongo.js';
import { construirOrden, paginar } from '../common/paginacion.js';
import { hoyEcuador } from '../common/utils/tiempo.js';
import { redondear } from '../pagos/cuotas.js';
import type { GarantiasQueryDto, MovimientoGarantiaDto } from './dto/garantia.dto.js';
import { Garantia } from './garantia.schema.js';

const POPULATE = [
  { path: 'contrato', select: 'codigo estado fechaInicio fechaFin' },
  { path: 'arrendatario', select: 'identificacion nombres apellidos' },
];

@Injectable()
export class GarantiasService {
  constructor(@InjectModel(Garantia.name) private readonly garantias: Model<Garantia>) {}

  listar(q: GarantiasQueryDto, usuario: UsuarioAutenticado) {
    const filtro: Record<string, unknown> = { ...filtroPorArrendatario(usuario) };
    if (q.contratoId) filtro.contratoId = new Types.ObjectId(q.contratoId);
    if (q.arrendatarioId && usuario.rol !== 'arrendatario') filtro.arrendatarioId = new Types.ObjectId(q.arrendatarioId);
    if (q.oficinaId) filtro.oficinaId = new Types.ObjectId(q.oficinaId);
    if (q.conSaldo === 'true') filtro.saldo = { $gt: 0 };
    return paginar(this.garantias, filtro, q, {
      orden: construirOrden(q.sort, { saldo: 'saldo', createdAt: 'createdAt' }, { createdAt: -1 }),
      populate: POPULATE,
    });
  }

  async obtener(id: string, usuario: UsuarioAutenticado) {
    const g = await obtenerOFallar(this.garantias, id, 'Garantía');
    asegurarAccesoArrendatario(usuario, g.arrendatarioId);
    return g.populate(POPULATE);
  }

  /** Descuento (con justificación) o devolución parcial/total; ninguno supera el saldo. Una recepción suma al recibido. */
  async movimiento(id: string, d: MovimientoGarantiaDto, usuario: UsuarioAutenticado) {
    const g = await obtenerOFallar(this.garantias, id, 'Garantía');
    const monto = redondear(d.monto);
    if (d.tipo === 'descuento' && !d.justificacion?.trim()) {
      throw solicitudInvalida('Los datos enviados no son válidos', [{ campo: 'justificacion', mensaje: 'El descuento requiere una justificación' }]);
    }
    if (d.tipo !== 'recepcion' && monto - g.saldo > 0.001) {
      throw solicitudInvalida('Los datos enviados no son válidos', [{ campo: 'monto', mensaje: `El monto ($${monto}) supera el saldo de la garantía ($${g.saldo})` }]);
    }
    g.movimientos.push({
      tipo: d.tipo,
      monto,
      fecha: d.fecha ?? hoyEcuador(),
      justificacion: d.justificacion ?? '',
      registradoPor: new Types.ObjectId(usuario.sub),
    } as never);
    if (d.tipo === 'recepcion') g.montoRecibido = redondear(g.montoRecibido + monto);
    if (d.tipo === 'descuento') g.totalDescuentos = redondear(g.totalDescuentos + monto);
    if (d.tipo === 'devolucion') g.totalDevuelto = redondear(g.totalDevuelto + monto);
    g.saldo = redondear(g.montoRecibido - g.totalDescuentos - g.totalDevuelto);
    await g.save();
    return g.populate(POPULATE);
  }
}

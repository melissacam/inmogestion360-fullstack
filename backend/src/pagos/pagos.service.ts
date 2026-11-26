import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Types, type Model } from 'mongoose';
import { asegurarAccesoArrendatario, filtroPorArrendatario } from '../auth/alcance.js';
import type { UsuarioAutenticado } from '../auth/roles.js';
import { conflicto, solicitudInvalida } from '../common/errores.js';
import { obtenerOFallar } from '../common/mongo.js';
import { construirOrden, Pagina } from '../common/paginacion.js';
import { hoyEcuador } from '../common/utils/tiempo.js';
import { Contrato } from '../contratos/contrato.schema.js';
import { conEstado, estadoPorMonto, filtroEstadoPago, redondear } from './cuotas.js';
import type { PagosQueryDto, RegistrarAbonoDto } from './dto/pago.dto.js';
import { Pago } from './pago.schema.js';

const ORDEN = { fechaVencimiento: 'fechaVencimiento', periodo: 'periodo', monto: 'monto', estado: 'estado', createdAt: 'createdAt' };
const POPULATE = [
  { path: 'contrato', select: 'codigo estado' },
  { path: 'arrendatario', select: 'identificacion nombres apellidos' },
  { path: 'inmueble', select: 'referencia direccion ciudad' },
];

@Injectable()
export class PagosService {
  constructor(
    @InjectModel(Pago.name) private readonly pagos: Model<Pago>,
    @InjectModel(Contrato.name) private readonly contratos: Model<Contrato>,
  ) {}

  async listar(q: PagosQueryDto, usuario: UsuarioAutenticado) {
    const hoy = hoyEcuador();
    const filtro: Record<string, unknown> = { ...filtroPorArrendatario(usuario) };
    if (q.contratoId) filtro.contratoId = new Types.ObjectId(q.contratoId);
    if (q.arrendatarioId && usuario.rol !== 'arrendatario') filtro.arrendatarioId = new Types.ObjectId(q.arrendatarioId);
    if (q.oficinaId) filtro.oficinaId = new Types.ObjectId(q.oficinaId);
    if (q.periodo) filtro.periodo = q.periodo;
    if (q.desde || q.hasta) filtro.fechaVencimiento = { ...(q.desde ? { $gte: q.desde } : {}), ...(q.hasta ? { $lte: q.hasta } : {}) };
    // El estado efectivo (vencido) depende de la fecha: se combina con $and.
    const final = q.estado?.length ? { $and: [filtro, filtroEstadoPago(q.estado, hoy)] } : filtro;
    const [data, total] = await Promise.all([
      this.pagos
        .find(final)
        .sort(construirOrden(q.sort, ORDEN, { fechaVencimiento: 1 }))
        .skip((q.page - 1) * q.limit)
        .limit(q.limit)
        .populate(POPULATE)
        .lean({ virtuals: true }),
      this.pagos.countDocuments(final),
    ]);
    return new Pagina(data.map((p) => conEstado(p, hoy)), total, q.page, q.limit);
  }

  async obtener(id: string, usuario: UsuarioAutenticado) {
    const p = await this.pagos.findById(id).populate(POPULATE).lean({ virtuals: true });
    if (!p) return obtenerOFallar(this.pagos, id, 'Pago');
    asegurarAccesoArrendatario(usuario, p.arrendatarioId);
    return conEstado(p);
  }

  /** Abono parcial o total: nunca supera el saldo de la cuota. */
  async abonar(id: string, d: RegistrarAbonoDto, usuario: UsuarioAutenticado) {
    const p = await obtenerOFallar(this.pagos, id, 'Pago');
    const contrato = await this.contratos.findById(p.contratoId).select('estado codigo');
    if (contrato && contrato.estado === 'cancelado' && p.pagado === 0) {
      throw conflicto(`El contrato ${contrato.codigo} está cancelado`, undefined, 'INVALID_STATE');
    }
    const saldo = redondear(p.monto - p.pagado);
    if (saldo <= 0) throw conflicto('La cuota ya está pagada', { saldo }, 'INVALID_STATE');
    if (d.monto - saldo > 0.001) {
      throw solicitudInvalida('Los datos enviados no son válidos', [{ campo: 'monto', mensaje: `El abono ($${d.monto}) supera el saldo de la cuota ($${saldo})` }]);
    }
    p.abonos.push({
      fecha: d.fecha ?? hoyEcuador(),
      monto: redondear(d.monto),
      metodo: d.metodo,
      comprobante: d.comprobante ?? '',
      observacion: d.observacion ?? '',
      registradoPor: new Types.ObjectId(usuario.sub),
    } as never);
    p.pagado = redondear(p.pagado + d.monto);
    p.estado = estadoPorMonto(p.monto, p.pagado);
    await p.save();
    return this.obtener(id, usuario);
  }
}

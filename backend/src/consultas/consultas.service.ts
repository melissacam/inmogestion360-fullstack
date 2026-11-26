import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Types, type Model, type PipelineStage } from 'mongoose';
import { Arrendatario } from '../arrendatarios/arrendatario.schema.js';
import { hoyEcuador, sumarDias } from '../common/utils/tiempo.js';
import { Contrato } from '../contratos/contrato.schema.js';
import { Garantia } from '../garantias/garantia.schema.js';
import { Inmueble } from '../inmuebles/schemas/inmueble.schema.js';
import { Oficina } from '../oficinas/oficina.schema.js';
import { Pago } from '../pagos/pago.schema.js';

export type FilaConsulta = Record<string, string | number | null>;

export interface FiltrosConsulta {
  ciudad?: string;
  precioMin?: number;
  precioMax?: number;
  dias?: number;
  desde?: string;
  hasta?: string;
  oficinaId?: string;
  inmuebleId?: string;
  arrendatarioId?: string;
}

const r2 = (n: number) => Math.round((n ?? 0) * 100) / 100;
const nombre = (p?: { nombres?: string; apellidos?: string } | null) => (p ? `${p.nombres ?? ''} ${p.apellidos ?? ''}`.trim() : '');
const lookup = (from: string, local: string, as: string): PipelineStage[] => [
  { $lookup: { from, localField: local, foreignField: '_id', as } },
  { $unwind: { path: `$${as}`, preserveNullAndEmptyArrays: true } },
];
const primerDiaMes = (fecha: string) => `${fecha.slice(0, 7)}-01`;

/**
 * Casos del apartado 13.1, resueltos con agregaciones/filtros en MongoDB.
 * Cada caso devuelve filas planas (también las usan los reportes Excel).
 */
@Injectable()
export class ConsultasService {
  constructor(
    @InjectModel(Inmueble.name) private readonly inmuebles: Model<Inmueble>,
    @InjectModel(Contrato.name) private readonly contratos: Model<Contrato>,
    @InjectModel(Pago.name) private readonly pagos: Model<Pago>,
    @InjectModel(Garantia.name) private readonly garantias: Model<Garantia>,
    @InjectModel(Oficina.name) private readonly oficinas: Model<Oficina>,
    @InjectModel(Arrendatario.name) private readonly arrendatarios: Model<Arrendatario>,
  ) {}

  /** 1. Casas disponibles por ciudad y rango de precios (venta o alquiler). */
  async casasDisponibles(f: FiltrosConsulta): Promise<FilaConsulta[]> {
    const filtro: Record<string, unknown> = { tipo: 'casa', estado: 'disponible' };
    if (f.ciudad) filtro.ciudad = new RegExp(`^${f.ciudad.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i');
    const precio = { $ifNull: ['$precio.alquilerMensual', '$precio.venta'] };
    const rango: Record<string, unknown>[] = [];
    if (f.precioMin != null) rango.push({ $gte: [precio, f.precioMin] });
    if (f.precioMax != null) rango.push({ $lte: [precio, f.precioMax] });
    const filas = await this.inmuebles.aggregate([
      { $match: filtro },
      ...(rango.length ? [{ $match: { $expr: { $and: rango } } }] : []),
      { $sort: { ciudad: 1, referencia: 1 } },
    ]);
    return filas.map((i) => ({
      referencia: i.referencia,
      ciudad: i.ciudad,
      zona: i.zona,
      modalidad: i.modalidad,
      precioVenta: i.precio?.venta ?? null,
      alquilerMensual: i.precio?.alquilerMensual ?? null,
      superficie: i.superficie,
    }));
  }

  /** 2. Inmuebles actualmente alquilados (con su contrato activo). */
  async inmueblesAlquilados(f: FiltrosConsulta): Promise<FilaConsulta[]> {
    const filas = await this.contratos.aggregate([
      { $match: { estado: 'activo', ...(f.oficinaId ? { oficinaId: new Types.ObjectId(f.oficinaId) } : {}) } },
      ...lookup('inmuebles', 'inmuebleId', 'inm'),
      ...lookup('arrendatarios', 'arrendatarioId', 'arr'),
      ...lookup('oficinas', 'oficinaId', 'ofi'),
      { $sort: { 'inm.referencia': 1 } },
    ]);
    return filas.map((c) => ({
      referencia: c.inm?.referencia,
      ciudad: c.inm?.ciudad,
      tipo: c.inm?.tipo,
      contrato: c.codigo,
      arrendatario: nombre(c.arr),
      oficina: c.ofi?.codigo,
      canonMensual: c.canonMensual,
      fechaFin: c.fechaFin,
    }));
  }

  /** 3. Contratos activos que vencen en los próximos N días (30 por defecto). */
  async contratosPorVencer(f: FiltrosConsulta): Promise<FilaConsulta[]> {
    const hoy = hoyEcuador();
    const limite = sumarDias(hoy, f.dias ?? 30);
    const filas = await this.contratos.aggregate([
      { $match: { estado: 'activo', fechaFin: { $gte: hoy, $lte: limite }, ...(f.oficinaId ? { oficinaId: new Types.ObjectId(f.oficinaId) } : {}) } },
      ...lookup('inmuebles', 'inmuebleId', 'inm'),
      ...lookup('arrendatarios', 'arrendatarioId', 'arr'),
      ...lookup('oficinas', 'oficinaId', 'ofi'),
      { $sort: { fechaFin: 1 } },
    ]);
    return filas.map((c) => ({
      contrato: c.codigo,
      inmueble: c.inm?.referencia,
      ciudad: c.inm?.ciudad,
      arrendatario: nombre(c.arr),
      telefono: c.arr?.telefono,
      oficina: c.ofi?.codigo,
      fechaFin: c.fechaFin,
      diasRestantes: Math.round((Date.parse(c.fechaFin) - Date.parse(hoy)) / 86_400_000),
      canonMensual: c.canonMensual,
    }));
  }

  /** 4. Arrendatarios con pagos vencidos (cuotas con saldo y fecha pasada). */
  async arrendatariosMorosos(f: FiltrosConsulta): Promise<FilaConsulta[]> {
    const filas = await this.pagos.aggregate([
      { $match: { estado: { $in: ['pendiente', 'parcial'] }, fechaVencimiento: { $lt: hoyEcuador() }, ...(f.oficinaId ? { oficinaId: new Types.ObjectId(f.oficinaId) } : {}) } },
      { $group: { _id: '$arrendatarioId', cuotas: { $sum: 1 }, deuda: { $sum: { $subtract: ['$monto', '$pagado'] } }, masAntigua: { $min: '$fechaVencimiento' } } },
      ...lookup('arrendatarios', '_id', 'arr'),
      { $sort: { deuda: -1 } },
    ]);
    return filas.map((g) => ({
      identificacion: g.arr?.identificacion,
      arrendatario: nombre(g.arr),
      telefono: g.arr?.telefono,
      email: g.arr?.email,
      cuotasVencidas: g.cuotas,
      deudaVencida: r2(g.deuda),
      vencidaDesde: g.masAntigua,
    }));
  }

  /** 5. Ingresos por período (abonos cobrados entre desde y hasta), agrupados por mes. */
  async ingresos(f: FiltrosConsulta): Promise<FilaConsulta[]> {
    const hasta = f.hasta ?? hoyEcuador();
    const desde = f.desde ?? primerDiaMes(sumarDias(hasta, -180));
    const filas = await this.pagos.aggregate([
      ...(f.oficinaId ? [{ $match: { oficinaId: new Types.ObjectId(f.oficinaId) } }] : []),
      { $unwind: '$abonos' },
      { $match: { 'abonos.fecha': { $gte: desde, $lte: hasta } } },
      { $group: { _id: { $substr: ['$abonos.fecha', 0, 7] }, abonos: { $sum: 1 }, total: { $sum: '$abonos.monto' } } },
      { $sort: { _id: 1 } },
    ]);
    return filas.map((g) => ({ mes: g._id, abonos: g.abonos, total: r2(g.total) }));
  }

  /** 6. Historial de alquileres por inmueble (todos los contratos, o los de un inmueble). */
  async historialInmueble(f: FiltrosConsulta): Promise<FilaConsulta[]> {
    const filas = await this.contratos.aggregate([
      { $match: f.inmuebleId ? { inmuebleId: new Types.ObjectId(f.inmuebleId) } : {} },
      ...lookup('inmuebles', 'inmuebleId', 'inm'),
      ...lookup('arrendatarios', 'arrendatarioId', 'arr'),
      { $sort: { 'inm.referencia': 1, fechaInicio: -1 } },
    ]);
    return filas.map((c) => ({
      inmueble: c.inm?.referencia,
      ciudad: c.inm?.ciudad,
      contrato: c.codigo,
      arrendatario: nombre(c.arr),
      fechaInicio: c.fechaInicio,
      fechaFin: c.fechaFin,
      canonMensual: c.canonMensual,
      estado: c.estado,
    }));
  }

  /** 7. Oficinas ordenadas por número de contratos activos. */
  async oficinasPorContratos(): Promise<FilaConsulta[]> {
    const filas = await this.oficinas.aggregate([
      {
        $lookup: {
          from: 'contratos',
          let: { o: '$_id' },
          pipeline: [{ $match: { $expr: { $and: [{ $eq: ['$oficinaId', '$$o'] }, { $eq: ['$estado', 'activo'] }] } } }],
          as: 'activos',
        },
      },
      { $project: { codigo: 1, nombre: 1, ciudad: 1, activos: { $size: '$activos' }, canonTotal: { $sum: '$activos.canonMensual' } } },
      { $sort: { activos: -1, codigo: 1 } },
    ]);
    return filas.map((o) => ({ codigo: o.codigo, oficina: o.nombre, ciudad: o.ciudad, contratosActivos: o.activos, canonMensualTotal: r2(o.canonTotal) }));
  }

  /** 8. Pagos pendientes (no vencidos aún, con saldo) agrupados por arrendatario. */
  async pagosPendientes(f: FiltrosConsulta): Promise<FilaConsulta[]> {
    const filas = await this.pagos.aggregate([
      {
        $match: {
          estado: { $in: ['pendiente', 'parcial'] },
          fechaVencimiento: { $gte: hoyEcuador(), ...(f.hasta ? { $lte: f.hasta } : {}) },
          ...(f.arrendatarioId ? { arrendatarioId: new Types.ObjectId(f.arrendatarioId) } : {}),
        },
      },
      { $group: { _id: '$arrendatarioId', cuotas: { $sum: 1 }, saldo: { $sum: { $subtract: ['$monto', '$pagado'] } }, proxima: { $min: '$fechaVencimiento' } } },
      ...lookup('arrendatarios', '_id', 'arr'),
      { $sort: { proxima: 1 } },
    ]);
    return filas.map((g) => ({
      identificacion: g.arr?.identificacion,
      arrendatario: nombre(g.arr),
      cuotasPendientes: g.cuotas,
      saldoPendiente: r2(g.saldo),
      proximoVencimiento: g.proxima,
    }));
  }

  /** 9. Ocupación por inmueble en un período: días cubiertos por contratos activos/finalizados ÷ días del período. */
  async ocupacion(f: FiltrosConsulta): Promise<FilaConsulta[]> {
    const hasta = f.hasta ?? hoyEcuador();
    const desde = f.desde ?? sumarDias(hasta, -365);
    const diasPeriodo = Math.round((Date.parse(hasta) - Date.parse(desde)) / 86_400_000) + 1;
    const filas = await this.contratos.aggregate([
      { $match: { estado: { $in: ['activo', 'finalizado'] }, fechaInicio: { $lte: hasta }, fechaFin: { $gte: desde } } },
      {
        $project: {
          inmuebleId: 1,
          ini: { $dateFromString: { dateString: { $cond: [{ $gt: ['$fechaInicio', desde] }, '$fechaInicio', desde] } } },
          fin: { $dateFromString: { dateString: { $cond: [{ $lt: ['$fechaFin', hasta] }, '$fechaFin', hasta] } } },
        },
      },
      { $project: { inmuebleId: 1, dias: { $add: [{ $dateDiff: { startDate: '$ini', endDate: '$fin', unit: 'day' } }, 1] } } },
      { $group: { _id: '$inmuebleId', dias: { $sum: '$dias' }, contratos: { $sum: 1 } } },
      ...lookup('inmuebles', '_id', 'inm'),
      { $sort: { dias: -1 } },
    ]);
    return filas.map((g) => {
      const dias = Math.min(g.dias, diasPeriodo);
      return {
        inmueble: g.inm?.referencia,
        ciudad: g.inm?.ciudad,
        contratos: g.contratos,
        diasAlquilado: dias,
        diasPeriodo,
        ocupacionPct: r2((dias / diasPeriodo) * 100),
      };
    });
  }

  /** 10. Garantías con saldo pendiente de devolución. */
  async garantiasPendientes(f: FiltrosConsulta): Promise<FilaConsulta[]> {
    const filas = await this.garantias.aggregate([
      { $match: { saldo: { $gt: 0 }, ...(f.oficinaId ? { oficinaId: new Types.ObjectId(f.oficinaId) } : {}) } },
      ...lookup('contratos', 'contratoId', 'ctr'),
      ...lookup('arrendatarios', 'arrendatarioId', 'arr'),
      { $sort: { saldo: -1 } },
    ]);
    return filas.map((g) => ({
      contrato: g.ctr?.codigo,
      estadoContrato: g.ctr?.estado,
      arrendatario: nombre(g.arr),
      recibido: r2(g.montoRecibido),
      descuentos: r2(g.totalDescuentos),
      devuelto: r2(g.totalDevuelto),
      saldoPorDevolver: r2(g.saldo),
    }));
  }
}

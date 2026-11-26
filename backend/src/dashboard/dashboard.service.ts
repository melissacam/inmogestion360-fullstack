import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { Model } from 'mongoose';
import { hoyEcuador, sumarDias } from '../common/utils/tiempo.js';
import { Contrato } from '../contratos/contrato.schema.js';
import { Garantia } from '../garantias/garantia.schema.js';
import { Inmueble } from '../inmuebles/schemas/inmueble.schema.js';
import { Pago } from '../pagos/pago.schema.js';

const r2 = (n: number) => Math.round((n ?? 0) * 100) / 100;

/** Últimos N meses como AAAA-MM (el actual incluido). */
function ultimosMeses(hoy: string, n: number): string[] {
  const [y, m] = hoy.split('-').map(Number);
  return Array.from({ length: n }, (_, i) => new Date(Date.UTC(y, m - 1 - (n - 1 - i), 1)).toISOString().slice(0, 7));
}

/** Dashboard administrativo (RF-21): KPIs y series calculados con agregaciones en el servidor. */
@Injectable()
export class DashboardService {
  constructor(
    @InjectModel(Inmueble.name) private readonly inmuebles: Model<Inmueble>,
    @InjectModel(Contrato.name) private readonly contratos: Model<Contrato>,
    @InjectModel(Pago.name) private readonly pagos: Model<Pago>,
    @InjectModel(Garantia.name) private readonly garantias: Model<Garantia>,
  ) {}

  async obtener() {
    const hoy = hoyEcuador();
    const mes = hoy.slice(0, 7);
    const meses = ultimosMeses(hoy, 6);
    const finMes = `${mes}-31`;

    const [[inm], [ctr], [pag], [gar], ingresos, porCiudad, porOficina] = await Promise.all([
      this.inmuebles.aggregate([
        {
          $facet: {
            total: [{ $count: 'n' }],
            porEstado: [{ $group: { _id: '$estado', n: { $sum: 1 } } }, { $sort: { n: -1 } }],
          },
        },
      ]),
      this.contratos.aggregate([
        { $match: { estado: 'activo' } },
        { $group: { _id: null, activos: { $sum: 1 }, porVencer: { $sum: { $cond: [{ $and: [{ $gte: ['$fechaFin', hoy] }, { $lte: ['$fechaFin', sumarDias(hoy, 30)] }] }, 1, 0] } } } },
      ]),
      this.pagos.aggregate([
        { $match: { estado: { $in: ['pendiente', 'parcial', 'pagado'] } } },
        {
          $group: {
            _id: null,
            pendientes: { $sum: { $cond: [{ $and: [{ $ne: ['$estado', 'pagado'] }, { $gte: ['$fechaVencimiento', hoy] }] }, 1, 0] } },
            montoPendiente: { $sum: { $cond: [{ $and: [{ $ne: ['$estado', 'pagado'] }, { $gte: ['$fechaVencimiento', hoy] }] }, { $subtract: ['$monto', '$pagado'] }, 0] } },
            vencidos: { $sum: { $cond: [{ $and: [{ $ne: ['$estado', 'pagado'] }, { $lt: ['$fechaVencimiento', hoy] }] }, 1, 0] } },
            montoVencido: { $sum: { $cond: [{ $and: [{ $ne: ['$estado', 'pagado'] }, { $lt: ['$fechaVencimiento', hoy] }] }, { $subtract: ['$monto', '$pagado'] }, 0] } },
            // Cobrado vs pendiente de las cuotas exigibles hasta fin de este mes
            cobrado: { $sum: { $cond: [{ $lte: ['$fechaVencimiento', finMes] }, '$pagado', 0] } },
            porCobrar: { $sum: { $cond: [{ $lte: ['$fechaVencimiento', finMes] }, { $subtract: ['$monto', '$pagado'] }, 0] } },
          },
        },
      ]),
      this.garantias.aggregate([{ $match: { saldo: { $gt: 0 } } }, { $group: { _id: null, monto: { $sum: '$saldo' }, n: { $sum: 1 } } }]),
      this.pagos.aggregate<{ _id: string; total: number }>([
        { $unwind: '$abonos' },
        { $match: { 'abonos.fecha': { $gte: `${meses[0]}-01` } } },
        { $group: { _id: { $substr: ['$abonos.fecha', 0, 7] }, total: { $sum: '$abonos.monto' } } },
      ]),
      this.contratos.aggregate<{ _id: string; n: number }>([
        { $match: { estado: 'activo' } },
        { $lookup: { from: 'inmuebles', localField: 'inmuebleId', foreignField: '_id', as: 'i' } },
        { $group: { _id: { $first: '$i.ciudad' }, n: { $sum: 1 } } },
        { $sort: { n: -1, _id: 1 } },
      ]),
      this.inmuebles.aggregate<{ _id: string; n: number }>([
        { $match: { estado: 'alquilado' } },
        { $lookup: { from: 'oficinas', localField: 'oficinaResponsableId', foreignField: '_id', as: 'o' } },
        { $group: { _id: { $first: '$o.codigo' }, n: { $sum: 1 } } },
        { $sort: { n: -1, _id: 1 } },
      ]),
    ]);

    const porEstado = Object.fromEntries((inm.porEstado as { _id: string; n: number }[]).map((e) => [e._id, e.n]));
    const total = inm.total[0]?.n ?? 0;
    const alquilados = porEstado['alquilado'] ?? 0;
    const ingresoPorMes = new Map(ingresos.map((g) => [g._id, g.total]));

    return {
      kpis: {
        totalInmuebles: total,
        disponibles: porEstado['disponible'] ?? 0,
        alquilados,
        ocupacionPct: total ? r2((alquilados / total) * 100) : 0,
        contratosActivos: ctr?.activos ?? 0,
        proximosAVencer: ctr?.porVencer ?? 0,
        ingresosMes: r2(ingresoPorMes.get(mes) ?? 0),
        pagosPendientes: pag?.pendientes ?? 0,
        montoPendiente: r2(pag?.montoPendiente ?? 0),
        pagosVencidos: pag?.vencidos ?? 0,
        montoVencido: r2(pag?.montoVencido ?? 0),
        garantiasPorDevolver: r2(gar?.monto ?? 0),
      },
      graficos: {
        ingresos6Meses: meses.map((m) => ({ etiqueta: m, valor: r2(ingresoPorMes.get(m) ?? 0) })),
        inmueblesPorEstado: (inm.porEstado as { _id: string; n: number }[]).map((e) => ({ etiqueta: e._id, valor: e.n })),
        contratosPorCiudad: porCiudad.map((g) => ({ etiqueta: g._id ?? '—', valor: g.n })),
        cobradoVsPendiente: [
          { etiqueta: 'Cobrado', valor: r2(pag?.cobrado ?? 0) },
          { etiqueta: 'Pendiente', valor: r2(pag?.porCobrar ?? 0) },
        ],
        alquiladosPorOficina: porOficina.map((g) => ({ etiqueta: g._id ?? '—', valor: g.n })),
      },
      generadoEn: new Date().toISOString(),
    };
  }
}

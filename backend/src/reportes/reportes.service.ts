import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import ExcelJS from 'exceljs';
import { Types, type Model } from 'mongoose';
import { Arrendatario } from '../arrendatarios/arrendatario.schema.js';
import { noEncontrado, solicitudInvalida } from '../common/errores.js';
import { hoyEcuador, sumarDias } from '../common/utils/tiempo.js';
import { ConsultasService, type FilaConsulta } from '../consultas/consultas.service.js';
import { Contrato } from '../contratos/contrato.schema.js';
import { Oficina } from '../oficinas/oficina.schema.js';
import { conEstado } from '../pagos/cuotas.js';
import { Pago } from '../pagos/pago.schema.js';

export const TIPOS_REPORTE = ['contratos', 'ingresos', 'pagos', 'estado-cuenta', 'garantias', 'oficinas'] as const;
export type TipoReporte = (typeof TIPOS_REPORTE)[number];

export interface FiltrosReporte {
  desde?: string;
  hasta?: string;
  oficinaId?: string;
  arrendatarioId?: string;
}

interface Columna {
  clave: string;
  titulo: string;
  ancho?: number;
  moneda?: boolean;
}

interface Hoja {
  nombre: string;
  titulo: string;
  columnas: Columna[];
  filas: FilaConsulta[];
}

const nombre = (p?: { nombres?: string; apellidos?: string } | null) => (p ? `${p.nombres ?? ''} ${p.apellidos ?? ''}`.trim() : '');
const r2 = (n: number) => Math.round((n ?? 0) * 100) / 100;
const oid = (id?: string) => (id ? new Types.ObjectId(id) : undefined);

/** Reportes del servidor exportados a Excel con exceljs (RF-23). */
@Injectable()
export class ReportesService {
  constructor(
    private readonly consultas: ConsultasService,
    @InjectModel(Contrato.name) private readonly contratos: Model<Contrato>,
    @InjectModel(Pago.name) private readonly pagos: Model<Pago>,
    @InjectModel(Oficina.name) private readonly oficinas: Model<Oficina>,
    @InjectModel(Arrendatario.name) private readonly arrendatarios: Model<Arrendatario>,
  ) {}

  async generar(tipo: TipoReporte, f: FiltrosReporte): Promise<{ buffer: Buffer; archivo: string }> {
    const hojas = await this.hojas(tipo, f);
    const libro = new ExcelJS.Workbook();
    libro.creator = 'InmoGestión 360';
    libro.created = new Date();
    const filtrosTexto = [f.desde && `desde ${f.desde}`, f.hasta && `hasta ${f.hasta}`, f.oficinaId && 'oficina filtrada'].filter(Boolean).join(' · ');
    for (const h of hojas) {
      const ws = libro.addWorksheet(h.nombre);
      ws.addRow([h.titulo]).font = { bold: true, size: 14 };
      ws.addRow([`Generado el ${hoyEcuador()}${filtrosTexto ? ' · ' + filtrosTexto : ''} · ${h.filas.length} registro(s)`]).font = { italic: true, color: { argb: 'FF666666' } };
      ws.addRow([]);
      const cab = ws.addRow(h.columnas.map((c) => c.titulo));
      cab.font = { bold: true, color: { argb: 'FFFFFFFF' } };
      cab.eachCell((c) => (c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF567899' } }));
      for (const fila of h.filas) ws.addRow(h.columnas.map((c) => fila[c.clave] ?? ''));
      h.columnas.forEach((c, i) => {
        const col = ws.getColumn(i + 1);
        col.width = c.ancho ?? Math.max(12, c.titulo.length + 2);
        if (c.moneda) col.numFmt = '"$"#,##0.00';
      });
      ws.views = [{ state: 'frozen', ySplit: 4 }];
    }
    const buffer = Buffer.from(await libro.xlsx.writeBuffer());
    return { buffer, archivo: `inmogestion360-${tipo}-${hoyEcuador()}.xlsx` };
  }

  private async hojas(tipo: TipoReporte, f: FiltrosReporte): Promise<Hoja[]> {
    switch (tipo) {
      case 'contratos':
        return [await this.contratosActivos(f)];
      case 'ingresos':
        return this.ingresos(f);
      case 'pagos':
        return [await this.pagosPendientesVencidos(f)];
      case 'estado-cuenta':
        return [await this.estadoCuenta(f)];
      case 'garantias':
        return [
          {
            nombre: 'Garantías',
            titulo: 'Garantías: recibido, descuentos, devoluciones y saldo por devolver',
            columnas: [
              { clave: 'contrato', titulo: 'Contrato', ancho: 16 },
              { clave: 'estadoContrato', titulo: 'Estado contrato', ancho: 15 },
              { clave: 'arrendatario', titulo: 'Arrendatario', ancho: 28 },
              { clave: 'recibido', titulo: 'Recibido', moneda: true },
              { clave: 'descuentos', titulo: 'Descuentos', moneda: true },
              { clave: 'devuelto', titulo: 'Devuelto', moneda: true },
              { clave: 'saldoPorDevolver', titulo: 'Saldo por devolver', moneda: true, ancho: 18 },
            ],
            filas: await this.consultas.garantiasPendientes({ oficinaId: f.oficinaId }),
          },
        ];
      case 'oficinas':
        return [await this.operacionesPorOficina(f)];
    }
  }

  /** Contratos activos, marcando los que vencen en ≤ 30 días. */
  private async contratosActivos(f: FiltrosReporte): Promise<Hoja> {
    const hoy = hoyEcuador();
    const limite = sumarDias(hoy, 30);
    const lista = await this.contratos
      .find({ estado: 'activo', ...(f.oficinaId ? { oficinaId: oid(f.oficinaId) } : {}), ...(f.hasta ? { fechaFin: { $lte: f.hasta } } : {}) })
      .sort({ fechaFin: 1 })
      .populate([{ path: 'inmueble', select: 'referencia ciudad' }, { path: 'arrendatario', select: 'nombres apellidos telefono' }, { path: 'oficina', select: 'codigo' }])
      .lean({ virtuals: true });
    return {
      nombre: 'Contratos activos',
      titulo: 'Contratos activos y próximos a vencer (30 días)',
      columnas: [
        { clave: 'codigo', titulo: 'Contrato', ancho: 16 },
        { clave: 'inmueble', titulo: 'Inmueble', ancho: 16 },
        { clave: 'ciudad', titulo: 'Ciudad', ancho: 14 },
        { clave: 'arrendatario', titulo: 'Arrendatario', ancho: 28 },
        { clave: 'oficina', titulo: 'Oficina' },
        { clave: 'fechaInicio', titulo: 'Inicio' },
        { clave: 'fechaFin', titulo: 'Fin' },
        { clave: 'canon', titulo: 'Canon', moneda: true },
        { clave: 'porVencer', titulo: 'Vence en ≤ 30 días', ancho: 18 },
      ],
      filas: lista.map((c) => {
        const x = c as unknown as Record<string, { referencia?: string; ciudad?: string; codigo?: string } & Record<string, string>>;
        return {
          codigo: c.codigo,
          inmueble: x.inmueble?.referencia ?? '',
          ciudad: x.inmueble?.ciudad ?? '',
          arrendatario: nombre(x.arrendatario as { nombres?: string; apellidos?: string }),
          oficina: x.oficina?.codigo ?? '',
          fechaInicio: c.fechaInicio,
          fechaFin: c.fechaFin,
          canon: c.canonMensual,
          porVencer: c.fechaFin >= hoy && c.fechaFin <= limite ? 'SÍ' : '',
        };
      }),
    };
  }

  /** Ingresos: resumen mensual + detalle de abonos. */
  private async ingresos(f: FiltrosReporte): Promise<Hoja[]> {
    const hasta = f.hasta ?? hoyEcuador();
    const desde = f.desde ?? `${sumarDias(hasta, -180).slice(0, 7)}-01`;
    const detalle = await this.pagos.aggregate([
      ...(f.oficinaId ? [{ $match: { oficinaId: oid(f.oficinaId) } }] : []),
      { $unwind: '$abonos' },
      { $match: { 'abonos.fecha': { $gte: desde, $lte: hasta } } },
      { $lookup: { from: 'contratos', localField: 'contratoId', foreignField: '_id', as: 'c' } },
      { $lookup: { from: 'arrendatarios', localField: 'arrendatarioId', foreignField: '_id', as: 'a' } },
      { $sort: { 'abonos.fecha': 1 } },
    ]);
    return [
      {
        nombre: 'Resumen mensual',
        titulo: `Ingresos por mes (${desde} a ${hasta})`,
        columnas: [{ clave: 'mes', titulo: 'Mes' }, { clave: 'abonos', titulo: 'Abonos' }, { clave: 'total', titulo: 'Total', moneda: true }],
        filas: await this.consultas.ingresos({ desde, hasta, oficinaId: f.oficinaId }),
      },
      {
        nombre: 'Detalle',
        titulo: 'Detalle de abonos cobrados',
        columnas: [
          { clave: 'fecha', titulo: 'Fecha' },
          { clave: 'contrato', titulo: 'Contrato', ancho: 16 },
          { clave: 'periodo', titulo: 'Cuota' },
          { clave: 'arrendatario', titulo: 'Arrendatario', ancho: 28 },
          { clave: 'metodo', titulo: 'Método', ancho: 14 },
          { clave: 'comprobante', titulo: 'Comprobante', ancho: 16 },
          { clave: 'monto', titulo: 'Monto', moneda: true },
        ],
        filas: detalle.map((p) => ({
          fecha: p.abonos.fecha,
          contrato: p.c[0]?.codigo ?? '',
          periodo: p.periodo,
          arrendatario: nombre(p.a[0]),
          metodo: p.abonos.metodo,
          comprobante: p.abonos.comprobante,
          monto: p.abonos.monto,
        })),
      },
    ];
  }

  private filaCuota(p: Record<string, unknown>): FilaConsulta {
    const c = conEstado(p as never) as unknown as Record<string, unknown> & { contrato?: { codigo: string }; arrendatario?: { nombres: string; apellidos: string } };
    return {
      contrato: c.contrato?.codigo ?? '',
      arrendatario: nombre(c.arrendatario),
      periodo: c.periodo as string,
      fechaVencimiento: c.fechaVencimiento as string,
      monto: c.monto as number,
      pagado: c.pagado as number,
      saldo: c.saldo as number,
      estado: c.estado as string,
    };
  }

  private readonly columnasCuota: Columna[] = [
    { clave: 'contrato', titulo: 'Contrato', ancho: 16 },
    { clave: 'arrendatario', titulo: 'Arrendatario', ancho: 28 },
    { clave: 'periodo', titulo: 'Periodo' },
    { clave: 'fechaVencimiento', titulo: 'Vence' },
    { clave: 'monto', titulo: 'Monto', moneda: true },
    { clave: 'pagado', titulo: 'Pagado', moneda: true },
    { clave: 'saldo', titulo: 'Saldo', moneda: true },
    { clave: 'estado', titulo: 'Estado' },
  ];

  /** Cuotas con saldo (pendientes y vencidas) con vencimiento en el rango. */
  private async pagosPendientesVencidos(f: FiltrosReporte): Promise<Hoja> {
    const venc: Record<string, string> = {};
    if (f.desde) venc.$gte = f.desde;
    venc.$lte = f.hasta ?? sumarDias(hoyEcuador(), 30);
    const lista = await this.pagos
      .find({ estado: { $in: ['pendiente', 'parcial'] }, fechaVencimiento: venc, ...(f.oficinaId ? { oficinaId: oid(f.oficinaId) } : {}) })
      .sort({ fechaVencimiento: 1 })
      .populate([{ path: 'contrato', select: 'codigo' }, { path: 'arrendatario', select: 'nombres apellidos' }])
      .lean({ virtuals: true });
    return { nombre: 'Pagos', titulo: 'Pagos pendientes y vencidos', columnas: this.columnasCuota, filas: lista.map((p) => this.filaCuota(p as never)) };
  }

  /** Estado de cuenta de un arrendatario: todas sus cuotas, con totales. */
  private async estadoCuenta(f: FiltrosReporte): Promise<Hoja> {
    if (!f.arrendatarioId) throw solicitudInvalida('Los datos enviados no son válidos', [{ campo: 'arrendatarioId', mensaje: 'Elija un arrendatario' }]);
    const a = await this.arrendatarios.findById(f.arrendatarioId);
    if (!a) throw noEncontrado('Arrendatario no encontrado');
    const filtro: Record<string, unknown> = { arrendatarioId: a._id };
    if (f.desde || f.hasta) filtro.fechaVencimiento = { ...(f.desde ? { $gte: f.desde } : {}), ...(f.hasta ? { $lte: f.hasta } : {}) };
    const lista = await this.pagos
      .find(filtro)
      .sort({ fechaVencimiento: 1 })
      .populate([{ path: 'contrato', select: 'codigo' }, { path: 'arrendatario', select: 'nombres apellidos' }])
      .lean({ virtuals: true });
    const filas = lista.map((p) => this.filaCuota(p as never));
    const suma = (k: string) => r2(filas.reduce((s, x) => s + Number(x[k] ?? 0), 0));
    filas.push({ contrato: 'TOTAL', arrendatario: '', periodo: '', fechaVencimiento: '', monto: suma('monto'), pagado: suma('pagado'), saldo: suma('saldo'), estado: '' });
    return { nombre: 'Estado de cuenta', titulo: `Estado de cuenta · ${a.nombres} ${a.apellidos} (${a.identificacion})`, columnas: this.columnasCuota, filas };
  }

  /** Operaciones por oficina en el período: contratos nuevos, activos, cobrado, pendiente y vencido. */
  private async operacionesPorOficina(f: FiltrosReporte): Promise<Hoja> {
    const hoy = hoyEcuador();
    const hasta = f.hasta ?? hoy;
    const desde = f.desde ?? `${hasta.slice(0, 4)}-01-01`;
    const oficinas = await this.oficinas.find(f.oficinaId ? { _id: f.oficinaId } : {}).sort({ codigo: 1 }).lean();
    const filas: FilaConsulta[] = [];
    for (const o of oficinas) {
      const [activos, nuevos, [cobro], [deuda]] = await Promise.all([
        this.contratos.countDocuments({ oficinaId: o._id, estado: 'activo' }),
        this.contratos.countDocuments({ oficinaId: o._id, fechaInicio: { $gte: desde, $lte: hasta } }),
        this.pagos.aggregate([{ $match: { oficinaId: o._id } }, { $unwind: '$abonos' }, { $match: { 'abonos.fecha': { $gte: desde, $lte: hasta } } }, { $group: { _id: null, t: { $sum: '$abonos.monto' } } }]),
        this.pagos.aggregate([
          { $match: { oficinaId: o._id, estado: { $in: ['pendiente', 'parcial'] } } },
          {
            $group: {
              _id: null,
              pendiente: { $sum: { $cond: [{ $gte: ['$fechaVencimiento', hoy] }, { $subtract: ['$monto', '$pagado'] }, 0] } },
              vencido: { $sum: { $cond: [{ $lt: ['$fechaVencimiento', hoy] }, { $subtract: ['$monto', '$pagado'] }, 0] } },
            },
          },
        ]),
      ]);
      filas.push({ codigo: o.codigo, oficina: o.nombre, ciudad: o.ciudad, contratosActivos: activos, contratosNuevos: nuevos, cobrado: r2(cobro?.t ?? 0), pendiente: r2(deuda?.pendiente ?? 0), vencido: r2(deuda?.vencido ?? 0) });
    }
    return {
      nombre: 'Oficinas',
      titulo: `Operaciones por oficina (${desde} a ${hasta})`,
      columnas: [
        { clave: 'codigo', titulo: 'Código' },
        { clave: 'oficina', titulo: 'Oficina', ancho: 26 },
        { clave: 'ciudad', titulo: 'Ciudad', ancho: 14 },
        { clave: 'contratosActivos', titulo: 'Contratos activos', ancho: 17 },
        { clave: 'contratosNuevos', titulo: 'Contratos nuevos', ancho: 17 },
        { clave: 'cobrado', titulo: 'Cobrado', moneda: true },
        { clave: 'pendiente', titulo: 'Pendiente', moneda: true },
        { clave: 'vencido', titulo: 'Vencido', moneda: true },
      ],
      filas,
    };
  }
}

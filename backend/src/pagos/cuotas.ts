import type { EstadoPago } from '../common/dominio.js';
import { hoyEcuador, sumarDias } from '../common/utils/tiempo.js';

const redondear = (n: number) => Math.round(n * 100) / 100;
export { redondear };

/** Meses completos entre inicio y fin (inclusive): 2026-12-01 → 2027-11-30 = 12. Mínimo 1. */
export function mesesDeContrato(fechaInicio: string, fechaFin: string): number {
  const [y1, m1, d1] = fechaInicio.split('-').map(Number);
  const [y2, m2, d2] = sumarDias(fechaFin, 1).split('-').map(Number);
  let meses = (y2 - y1) * 12 + (m2 - m1);
  if (d2 < d1) meses -= 1;
  return Math.max(1, meses);
}

/** Cuotas mensuales de un contrato: periodo AAAA-MM y vencimiento en el día pactado. */
export function calcularCuotas(fechaInicio: string, fechaFin: string, diaVencimiento: number, canon: number) {
  const [y, m] = fechaInicio.split('-').map(Number);
  const n = mesesDeContrato(fechaInicio, fechaFin);
  return Array.from({ length: n }, (_, k) => {
    const fecha = new Date(Date.UTC(y, m - 1 + k, 1));
    const periodo = fecha.toISOString().slice(0, 7);
    return {
      numeroCuota: k + 1,
      periodo,
      fechaVencimiento: `${periodo}-${String(diaVencimiento).padStart(2, '0')}`,
      monto: redondear(canon),
    };
  });
}

/** Estado guardado según lo pagado (pendiente / parcial / pagado). */
export function estadoPorMonto(monto: number, pagado: number): EstadoPago {
  if (pagado <= 0) return 'pendiente';
  return pagado + 0.001 >= monto ? 'pagado' : 'parcial';
}

/** Estado efectivo al consultar: "vencido" si la fecha pasó y queda saldo. */
export function estadoEfectivo(p: { estado: EstadoPago; fechaVencimiento: string; monto: number; pagado: number }, hoy = hoyEcuador()): EstadoPago {
  if (p.estado !== 'pagado' && p.fechaVencimiento < hoy && p.monto - p.pagado > 0.001) return 'vencido';
  return p.estado === 'vencido' ? estadoPorMonto(p.monto, p.pagado) : p.estado;
}

/** Añade `saldo` y el estado efectivo a una cuota (objeto plano). */
export function conEstado<T extends { estado: EstadoPago; fechaVencimiento: string; monto: number; pagado: number }>(p: T, hoy = hoyEcuador()) {
  return { ...p, saldo: redondear(p.monto - p.pagado), estado: estadoEfectivo(p, hoy) };
}

/** Filtro Mongo equivalente a un estado efectivo (para listar por estado). */
export function filtroEstadoPago(estados: EstadoPago[], hoy = hoyEcuador()): Record<string, unknown> {
  const o: Record<string, unknown>[] = [];
  for (const e of estados) {
    if (e === 'pagado') o.push({ estado: 'pagado' });
    if (e === 'vencido') o.push({ estado: { $in: ['pendiente', 'parcial'] }, fechaVencimiento: { $lt: hoy } });
    if (e === 'pendiente' || e === 'parcial') o.push({ estado: e, fechaVencimiento: { $gte: hoy } });
  }
  return o.length ? { $or: o } : {};
}

import { HORARIO } from '../models';

/** Zona horaria de la agencia: las reglas de agenda se evalúan en hora de Ecuador (igual que el backend). */
export const ZONA_HORARIA = 'America/Guayaquil';

/** Máxima anticipación para programar (mismo valor que el backend). */
export const DIAS_MAX_ANTICIPACION = 365;

export interface Instante {
  /** YYYY-MM-DD */
  fecha: string;
  /** HH:mm */
  hora: string;
}

/** Fecha y hora actuales en Ecuador, con independencia del huso del navegador. */
export function ahoraEcuador(base: Date = new Date()): Instante {
  const partes = new Intl.DateTimeFormat('en-CA', {
    timeZone: ZONA_HORARIA,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(base);
  const p = Object.fromEntries(partes.map((x) => [x.type, x.value]));
  return { fecha: `${p['year']}-${p['month']}-${p['day']}`, hora: `${p['hour']}:${p['minute']}` };
}

/** Suma días a una fecha YYYY-MM-DD (aritmética de calendario, sin husos). */
export function sumarDias(fecha: string, dias: number): string {
  const [y, m, d] = fecha.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + dias)).toISOString().slice(0, 10);
}

const aMinutos = (hora: string) => {
  const [h, m] = hora.split(':').map(Number);
  return h * 60 + m;
};
const aHora = (min: number) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;

/** Franjas de inicio de visita: 08:00, 08:30 … 17:30 (20 franjas de 30 min). */
export const FRANJAS: readonly string[] = (() => {
  const lista: string[] = [];
  for (let m = aMinutos(HORARIO.apertura); m <= aMinutos(HORARIO.ultimaFranja); m += HORARIO.minutosFranja) lista.push(aHora(m));
  return lista;
})();

/** Clave ordenable "YYYY-MM-DD HH:mm". */
export const claveInstante = (i: Instante) => `${i.fecha} ${i.hora}`;

/** ¿La fecha/hora es posterior al instante dado? */
export const esFutura = (i: Instante, ahora: Instante) => claveInstante(i) > claveInstante(ahora);

/**
 * "Su día ya llegó": regla para marcar una visita como realizada (se valida también en el backend).
 * Se compara sólo la fecha: el mismo día de la visita ya puede registrarse la impresión.
 */
export const diaLlego = (fecha: string, ahora: Instante) => fecha <= ahora.fecha;

/** Fecha como Date local a mediodía (para DatePipe sin saltos de huso). */
export const fechaLocal = (fecha: string) => new Date(`${fecha}T12:00:00`);

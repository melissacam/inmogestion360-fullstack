import { HORARIO } from '../models/constants.js';

/** Fecha y hora actuales en Ecuador (America/Guayaquil), con independencia del huso del servidor. */
export function ahoraEcuador(base: Date = new Date()): { fecha: string; hora: string } {
  const partes = new Intl.DateTimeFormat('en-CA', {
    timeZone: HORARIO.zonaHoraria,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(base);
  const p = Object.fromEntries(partes.map((x) => [x.type, x.value]));
  return { fecha: `${p.year}-${p.month}-${p.day}`, hora: `${p.hour}:${p.minute}` };
}

/** Suma días a una fecha YYYY-MM-DD (aritmética de calendario, sin husos). */
export function sumarDias(fecha: string, dias: number): string {
  const [y, m, d] = fecha.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + dias));
  return dt.toISOString().slice(0, 10);
}

const aMinutos = (hora: string): number => {
  const [h, m] = hora.split(':').map(Number);
  return h * 60 + m;
};

const aHora = (minutos: number): string =>
  `${String(Math.floor(minutos / 60)).padStart(2, '0')}:${String(minutos % 60).padStart(2, '0')}`;

/** Franjas de inicio de visita del horario de atención: 08:00, 08:30 … 17:30. */
export function franjasDelHorario(): string[] {
  const franjas: string[] = [];
  for (let m = aMinutos(HORARIO.apertura); m + HORARIO.minutosFranja <= aMinutos(HORARIO.cierre); m += HORARIO.minutosFranja) {
    franjas.push(aHora(m));
  }
  return franjas;
}

/**
 * Regla 4: valida que la franja esté en el futuro, dentro del horario de atención
 * (08:00–18:00, la última visita empieza a las 17:30) y alineada a franjas de 30 min.
 * Devuelve el mensaje de error o null si es válida.
 */
export function validarFranja(fecha: string, hora: string, ahora = ahoraEcuador()): string | null {
  const min = aMinutos(hora);
  if (min < aMinutos(HORARIO.apertura) || min + HORARIO.minutosFranja > aMinutos(HORARIO.cierre)) {
    return `Fuera del horario de atención (${HORARIO.apertura}–${HORARIO.cierre}); la última visita puede iniciar a las 17:30`;
  }
  if (min % HORARIO.minutosFranja !== 0) {
    return `Las visitas se agendan en franjas de ${HORARIO.minutosFranja} minutos (ej. 09:00, 09:30)`;
  }
  if (`${fecha} ${hora}` <= `${ahora.fecha} ${ahora.hora}`) {
    return 'No se pueden programar visitas en el pasado';
  }
  if (fecha > sumarDias(ahora.fecha, HORARIO.diasMaxAnticipacion)) {
    return `Solo se pueden programar visitas con hasta ${HORARIO.diasMaxAnticipacion} días de anticipación`;
  }
  return null;
}

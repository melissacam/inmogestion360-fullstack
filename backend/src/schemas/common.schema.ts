import { z } from 'zod';
import { PATRONES } from '../models/constants.js';

// Mensajes por defecto en español para todo el backend.
z.config(z.locales.es());

export const objectId = z.string().regex(/^[a-f\d]{24}$/i, 'Identificador inválido (se espera un ObjectId de 24 caracteres hex)');

export const idParamSchema = z.object({ id: objectId });

/** Texto obligatorio. El mensaje es neutro en género: "Campo obligatorio: la dirección". */
export const textoRequerido = (campo: string, max = 160) => {
  const obligatorio = `Campo obligatorio: ${campo.charAt(0).toLowerCase()}${campo.slice(1)}`;
  return z.string(obligatorio).trim().min(1, obligatorio).max(max, `${campo}: máximo ${max} caracteres`);
};

export const cedula = z.string().trim().regex(PATRONES.cedula, 'La cédula debe tener exactamente 10 dígitos');

export const telefono = z
  .string()
  .trim()
  .transform((v) => v.replace(/[\s-]/g, ''))
  .pipe(z.string().regex(PATRONES.telefono, 'Teléfono inválido (ej. 0991234567, 072123456 o +593991234567)'));

export const email = z.string().trim().toLowerCase().pipe(z.email('Correo electrónico inválido'));

export const urlImagen = z.url({ protocol: /^https?$/, error: 'URL de imagen inválida (debe empezar por http:// o https://)' });

/** Fecha calendario real en formato YYYY-MM-DD. */
export const fecha = z
  .string()
  .regex(PATRONES.fecha, 'La fecha debe tener formato YYYY-MM-DD')
  .refine((v) => {
    const [y, m, d] = v.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d));
    return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
  }, 'La fecha no existe en el calendario');

export const hora = z.string().regex(PATRONES.hora, 'La hora debe tener formato HH:mm (24 h)');

/** Números positivos que llegan en query string. */
export const numeroQuery = z.coerce.number('Debe ser un número').nonnegative('No puede ser negativo').optional();

/** Lista separada por comas en query string (`?estado=a,b`). */
export const listaQuery = <T extends readonly [string, ...string[]]>(valores: T) =>
  z
    .string()
    .transform((v) => v.split(',').map((s) => s.trim()).filter(Boolean))
    .pipe(z.array(z.enum(valores)))
    .optional();

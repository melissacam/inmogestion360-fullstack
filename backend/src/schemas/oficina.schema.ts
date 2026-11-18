import { z } from 'zod';
import { PATRONES } from '../models/constants.js';
import { email, objectId, telefono, textoRequerido } from './common.schema.js';

export const oficinaBodySchema = z.object({
  codigo: z
    .string('El código es obligatorio')
    .trim()
    .toUpperCase()
    .regex(PATRONES.codigoOficina, 'El código debe tener el formato OF-XXX (2 a 5 letras), ej. OF-MCH'),
  nombre: textoRequerido('El nombre'),
  ciudad: textoRequerido('La ciudad', 80),
  canton: textoRequerido('El cantón', 80),
  direccion: textoRequerido('La dirección', 240),
  telefono,
  email,
  responsable: textoRequerido('El responsable', 120),
});
export type OficinaBody = z.infer<typeof oficinaBodySchema>;

export const reasignarOficinaSchema = z.object({
  nuevaOficinaId: objectId,
  /** Qué relación reasignar: oficina responsable, custodia de llaves o ambas. */
  relacion: z.enum(['responsable', 'llaves', 'ambas']).default('ambas'),
});

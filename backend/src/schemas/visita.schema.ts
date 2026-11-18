import { z } from 'zod';
import { ESTADOS_VISITA } from '../models/constants.js';
import { fecha, hora, listaQuery, objectId } from './common.schema.js';

export const crearVisitaSchema = z.object({
  inmuebleId: objectId,
  clienteId: objectId,
  fecha,
  hora,
  comentario: z.string().trim().max(1000).default(''),
});
export type CrearVisitaBody = z.infer<typeof crearVisitaSchema>;

export const reprogramarVisitaSchema = z.object({
  fecha,
  hora,
  motivo: z.string().trim().max(500).default(''),
});
export type ReprogramarVisitaBody = z.infer<typeof reprogramarVisitaSchema>;

export const cancelarVisitaSchema = z.object({
  motivo: z.string().trim().max(500).default(''),
});

/**
 * Cierre de una visita: realizada (impresión del cliente OBLIGATORIA + calificación 1–5 opcional)
 * o cancelada (el comentario se toma como motivo, opcional).
 */
export const estadoVisitaSchema = z
  .object({
    estado: z.enum(['realizada', 'cancelada'], 'El estado solo puede cambiarse a "realizada" o "cancelada"'),
    comentario: z.string().trim().max(1000, 'Máximo 1000 caracteres').optional(),
    calificacion: z.number().int('La calificación debe ser entera').min(1, 'Mínimo 1').max(5, 'Máximo 5').nullish(),
  })
  .refine((b) => b.estado !== 'realizada' || !!b.comentario, {
    message: 'La impresión del cliente es obligatoria para marcar la visita como realizada',
    path: ['comentario'],
  });
export type EstadoVisitaBody = z.infer<typeof estadoVisitaSchema>;

export const visitaQuerySchema = z
  .object({
    inmuebleId: objectId.optional(),
    clienteId: objectId.optional(),
    estado: listaQuery(ESTADOS_VISITA),
    desde: fecha.optional(),
    hasta: fecha.optional(),
  })
  .refine((q) => !q.desde || !q.hasta || q.desde <= q.hasta, { message: '"desde" debe ser anterior o igual a "hasta"', path: ['hasta'] });
export type VisitaQuery = z.infer<typeof visitaQuerySchema>;

/**
 * Con `hora` → comprueba esa franja. Sin `hora` → devuelve TODAS las franjas del día
 * (libres / ocupadas / pasadas) para el selector del formulario.
 */
export const disponibilidadQuerySchema = z.object({
  inmuebleId: objectId,
  fecha,
  hora: hora.optional(),
  /** Al reprogramar, la visita propia no cuenta como conflicto. */
  excluirVisitaId: objectId.optional(),
  clienteId: objectId.optional(),
});
export type DisponibilidadQuery = z.infer<typeof disponibilidadQuerySchema>;
export type FranjaQuery = DisponibilidadQuery & { hora: string };

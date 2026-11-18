import { z } from 'zod';
import { MODALIDADES, TIPOS_INMUEBLE } from '../models/constants.js';
import { cedula, email, objectId, telefono, textoRequerido } from './common.schema.js';

const datosPersona = {
  cedula,
  nombres: textoRequerido('Los nombres', 80),
  apellidos: textoRequerido('Los apellidos', 80),
  telefono,
  email,
};

export const propietarioBodySchema = z.object({
  ...datosPersona,
  direccion: textoRequerido('La dirección', 240),
});
export type PropietarioBody = z.infer<typeof propietarioBodySchema>;

export const reasignarPropietarioSchema = z.object({ nuevoPropietarioId: objectId });

export const preferenciasSchema = z
  .object({
    tipos: z.array(z.enum(TIPOS_INMUEBLE)).default([]),
    ciudades: z.array(z.string().trim().min(1).max(80)).default([]),
    modalidad: z.enum(MODALIDADES).nullable().default(null),
    presupuestoMax: z.number().positive('El presupuesto debe ser mayor que 0').nullable().default(null),
    notas: z.string().trim().max(500).default(''),
  })
  .nullable()
  .default(null);

export const clienteBodySchema = z.object({
  ...datosPersona,
  preferencias: preferenciasSchema,
});
export type ClienteBody = z.infer<typeof clienteBodySchema>;

import type { Model } from 'mongoose';
import { HttpError } from '../utils/http-error.js';

/** Regla de unicidad verificada en el servicio (el índice único es la segunda barrera → 409). */
export async function asegurarUnico<T>(
  model: Model<T>,
  campo: string,
  valor: string,
  etiqueta: string,
  excluirId?: string,
): Promise<void> {
  const filtro: Record<string, unknown> = { [campo]: valor };
  if (excluirId) filtro._id = { $ne: excluirId };
  const existe = await model.exists(filtro);
  if (existe) {
    throw new HttpError(409, 'DUPLICATE', `Ya existe un registro con ${etiqueta} "${valor}"`, { campo, valor });
  }
}

/** Busca por id o lanza 404 con un mensaje legible. */
export async function obtenerOFallar<T>(model: Model<T>, id: string, entidad: string) {
  const doc = await model.findById(id);
  if (!doc) throw HttpError.notFound(`${entidad} no encontrado(a)`, { id });
  return doc;
}

/** Escapa un texto para usarlo de forma segura dentro de una RegExp. */
export const escaparRegex = (texto: string): string => texto.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Coincidencia exacta sin distinguir mayúsculas/minúsculas. */
export const igualSinMayusculas = (texto: string): RegExp => new RegExp(`^${escaparRegex(texto.trim())}$`, 'i');

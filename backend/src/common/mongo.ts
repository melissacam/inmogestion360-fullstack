import { ApiProperty } from '@nestjs/swagger';
import type { Model, SchemaOptions, Types } from 'mongoose';
import { conflicto, noEncontrado } from './errores.js';

/**
 * Serialización JSON común: incluye virtuals (relaciones pobladas), sin `__v`
 * ni el alias `id` (la API expone siempre `_id`, igual que en la Fase 1).
 */
const toJSON = {
  virtuals: true,
  versionKey: false,
  transform: (_doc: unknown, ret: Record<string, unknown>) => {
    delete ret.id;
    return ret;
  },
};

export const opcionesEsquema = {
  timestamps: true,
  versionKey: false,
  toJSON,
  toObject: toJSON,
} satisfies SchemaOptions;

/** Campos que añade MongoDB/Mongoose a todo documento (solo para la documentación de Swagger). */
export abstract class Documento {
  @ApiProperty({ type: String, example: '665f1c2b9a1e4b0012345678' }) _id: Types.ObjectId;
  @ApiProperty({ format: 'date-time' }) createdAt: Date;
  @ApiProperty({ format: 'date-time' }) updatedAt: Date;
}

/** Busca por id o lanza 404 con un mensaje legible. */
export async function obtenerOFallar<T>(modelo: Model<T>, id: string, entidad: string) {
  const doc = await modelo.findById(id);
  if (!doc) throw noEncontrado(`${entidad} no encontrado(a)`, { id });
  return doc;
}

/** Regla de unicidad verificada en el servicio (el índice único es la segunda barrera → 409). */
export async function asegurarUnico<T>(modelo: Model<T>, campo: string, valor: string, etiqueta: string, excluirId?: string): Promise<void> {
  const filtro: Record<string, unknown> = { [campo]: valor };
  if (excluirId) filtro._id = { $ne: excluirId };
  if (await modelo.exists(filtro)) {
    throw conflicto(`Ya existe un registro con ${etiqueta} "${valor}"`, { campo, valor }, 'DUPLICATE');
  }
}

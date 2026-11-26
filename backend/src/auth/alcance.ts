import { Types } from 'mongoose';
import { prohibido } from '../common/errores.js';
import type { UsuarioAutenticado } from './roles.js';

/**
 * Alcance de datos por usuario (permisos aplicados en el servidor).
 * El arrendatario sólo ve SUS contratos, pagos y garantía: los servicios de las fases C y D
 * combinan este filtro con el de la consulta y verifican cada recurso con `asegurarAccesoArrendatario`.
 */
export function filtroPorArrendatario(usuario: UsuarioAutenticado, campo = 'arrendatarioId'): Record<string, unknown> {
  if (usuario.rol !== 'arrendatario') return {};
  if (!usuario.arrendatarioId) throw prohibido('Su usuario no está vinculado a ningún arrendatario');
  return { [campo]: new Types.ObjectId(usuario.arrendatarioId) };
}

/** 403 si un arrendatario intenta ver un recurso de otro arrendatario. */
export function asegurarAccesoArrendatario(usuario: UsuarioAutenticado, arrendatarioIdRecurso: unknown): void {
  if (usuario.rol !== 'arrendatario') return;
  if (!usuario.arrendatarioId || String(arrendatarioIdRecurso) !== usuario.arrendatarioId) {
    throw prohibido('Sólo puede consultar sus propios contratos, pagos y garantía');
  }
}

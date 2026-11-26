/** Escapa un texto para usarlo de forma segura dentro de una RegExp. */
export const escaparRegex = (texto: string): string => texto.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Coincidencia exacta sin distinguir mayúsculas/minúsculas. */
export const igualSinMayusculas = (texto: string): RegExp => new RegExp(`^${escaparRegex(texto.trim())}$`, 'i');

/** Contiene el texto, sin distinguir mayúsculas/minúsculas. */
export const contiene = (texto: string): RegExp => new RegExp(escaparRegex(texto.trim()), 'i');

/** Filtro `$or` de búsqueda libre sobre varios campos. */
export function busquedaLibre(q: string | undefined, campos: readonly string[]): Record<string, unknown> | null {
  if (!q?.trim()) return null;
  const re = contiene(q);
  return { $or: campos.map((campo) => ({ [campo]: re })) };
}

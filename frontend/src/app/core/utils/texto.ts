/** Minúsculas y sin tildes: "Machalá " → "machala". Base de toda búsqueda textual. */
export function normalizar(texto: string | null | undefined): string {
  return (texto ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim();
}

/** Términos de búsqueda: cada palabra debe aparecer (AND), en cualquier orden. */
export function terminos(consulta: string): string[] {
  return normalizar(consulta).split(/\s+/).filter(Boolean);
}

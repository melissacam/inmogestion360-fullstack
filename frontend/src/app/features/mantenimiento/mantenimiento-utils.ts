/** Iniciales para el avatar de una persona ("María José Andrade" → "MA"). */
export function iniciales(p: { nombres: string; apellidos: string }): string {
  return `${p.nombres.trim().charAt(0)}${p.apellidos.trim().charAt(0)}`.toUpperCase();
}

/** Mayúsculas sin espacios extremos (referencias, códigos). */
export const mayusculas = (s: string) => s.trim().toUpperCase();

/** Teléfono sin espacios ni guiones (igual que el backend). */
export const telefonoLimpio = (s: string) => s.replace(/[\s-]/g, '');

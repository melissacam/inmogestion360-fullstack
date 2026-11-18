import type { AbstractControl, AsyncValidatorFn, ValidationErrors, ValidatorFn } from '@angular/forms';
import { catchError, map, of, switchMap, take, timer } from 'rxjs';
import type { InmueblesApi } from '../../core/api/recursos.api';
import { PATRONES } from '../../core/models';
import { normalizar } from '../../core/utils/texto';

/**
 * Validadores del dominio. Todos devuelven `{ clave: 'mensaje legible' }`, así
 * `app-campo` y el resumen de errores muestran el texto sin tablas de traducción.
 * Replican las reglas de los esquemas zod del backend (que vuelve a validar todo).
 */

const vacio = (v: unknown) =>
  v === null || v === undefined || (typeof v === 'string' && v.trim() === '') || (Array.isArray(v) && v.length === 0);

const error = (clave: string, mensaje: string): ValidationErrors => ({ [clave]: mensaje });

export const DEBOUNCE_REFERENCIA_MS = 450;

export const V = {
  requerido:
    (mensaje = 'Este campo es obligatorio'): ValidatorFn =>
    (c) =>
      vacio(c.value) ? error('requerido', mensaje) : null,

  maxLongitud:
    (max: number): ValidatorFn =>
    (c) =>
      typeof c.value === 'string' && c.value.trim().length > max ? error('maxLongitud', `Máximo ${max} caracteres`) : null,

  /** Patrón sobre el texto normalizado (por defecto: sin espacios extremos). */
  patron:
    (re: RegExp, mensaje: string, normalizarValor: (s: string) => string = (s) => s.trim()): ValidatorFn =>
    (c) =>
      vacio(c.value) || re.test(normalizarValor(String(c.value))) ? null : error('patron', mensaje),

  /** Número con mínimo inclusivo (`min`) o exclusivo (`mayorQue`), opcionalmente entero. */
  numero:
    (etiqueta: string, reglas: { min?: number; mayorQue?: number; max?: number; entero?: boolean }): ValidatorFn =>
    (c) => {
      if (vacio(c.value)) return null;
      const n = c.value as number;
      if (typeof n !== 'number' || Number.isNaN(n)) return error('numero', `${etiqueta} debe ser un número`);
      if (reglas.entero && !Number.isInteger(n)) return error('entero', `${etiqueta} debe ser un número entero`);
      if (reglas.mayorQue !== undefined && n <= reglas.mayorQue) return error('minimo', `${etiqueta} debe ser mayor que ${reglas.mayorQue}`);
      if (reglas.min !== undefined && n < reglas.min) return error('minimo', `${etiqueta}: mínimo ${reglas.min}`);
      if (reglas.max !== undefined && n > reglas.max) return error('maximo', `${etiqueta}: máximo ${reglas.max}`);
      return null;
    },

  /** Regla 1: superficies y precios estrictamente positivos. */
  positivo: (etiqueta: string) => V.numero(etiqueta, { mayorQue: 0 }),
  entero: (etiqueta: string, min: number) => V.numero(etiqueta, { entero: true, min }),

  email: () => V.patron(/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/, 'Correo electrónico inválido (ej. nombre@dominio.com)'),
  telefono: () =>
    V.patron(PATRONES.telefono, 'Teléfono inválido (ej. 0991234567, 072123456 o +593991234567)', (s) => s.replace(/[\s-]/g, '')),
  cedula: () => V.patron(PATRONES.cedula, 'La cédula debe tener exactamente 10 dígitos'),
  referencia: () =>
    V.patron(PATRONES.referencia, 'Formato INM-XXX-000 (ej. INM-MCH-001)', (s) => s.trim().toUpperCase()),
  codigoOficina: () => V.patron(PATRONES.codigoOficina, 'Formato OF-XXX (2 a 5 letras), ej. OF-MCH', (s) => s.trim().toUpperCase()),

  url:
    (mensaje = 'URL inválida: debe empezar por http:// o https://'): ValidatorFn =>
    (c) => {
      if (vacio(c.value)) return null;
      try {
        const u = new URL(String(c.value).trim());
        return u.protocol === 'http:' || u.protocol === 'https:' ? null : error('url', mensaje);
      } catch {
        return error('url', mensaje);
      }
    },

  /**
   * Unicidad contra la lista local del store (cédula, código). El backend lo
   * vuelve a comprobar (409 DUPLICATE) por si la lista local no está al día.
   */
  unicoEn:
    <T extends { _id: string }>(lista: () => readonly T[], valorDe: (item: T) => string, excluirId: () => string | null, mensaje: string): ValidatorFn =>
    (c) => {
      if (vacio(c.value)) return null;
      const buscado = normalizar(String(c.value));
      const id = excluirId();
      return lista().some((i) => i._id !== id && normalizar(valorDe(i)) === buscado) ? error('duplicado', mensaje) : null;
    },
};

/**
 * Validador ASÍNCRONO de referencia única (GET /inmuebles/referencia/:ref/disponible).
 *
 * Debounce: Angular cancela la suscripción anterior en cada cambio de valor, así
 * que el `timer` se reinicia con cada tecla y la petición sólo sale cuando el
 * usuario deja de escribir durante DEBOUNCE_REFERENCIA_MS. Mientras tanto el
 * control queda en estado PENDING ("Verificando…").
 * Sólo se ejecuta si los validadores síncronos pasan (formato correcto).
 */
export function referenciaDisponible(api: InmueblesApi, contexto: () => { excluirId: string | null; original: string | null }): AsyncValidatorFn {
  return (c: AbstractControl) => {
    const ref = String(c.value ?? '').trim().toUpperCase();
    const { excluirId, original } = contexto();
    if (!ref || ref === original) return of(null);
    return timer(DEBOUNCE_REFERENCIA_MS).pipe(
      switchMap(() => api.referenciaDisponible(ref, excluirId ?? undefined)),
      map((libre) => (libre ? null : error('referenciaTomada', `Ya existe un inmueble con la referencia ${ref}`))),
      // Sin conexión no se bloquea el formulario: el backend vuelve a validar (409) al guardar.
      catchError(() => of(null)),
      take(1),
    );
  };
}

/** Primer mensaje de error de un control (los validadores ya traen el texto). */
export function mensajeDe(errores: ValidationErrors | null): string | null {
  if (!errores) return null;
  for (const valor of Object.values(errores)) {
    if (typeof valor === 'string') return valor;
  }
  // Validadores nativos de Angular (por si se usan en algún sitio)
  if (errores['required']) return 'Este campo es obligatorio';
  if (errores['email']) return 'Correo electrónico inválido';
  if (errores['min']) return `Valor mínimo: ${errores['min'].min}`;
  if (errores['max']) return `Valor máximo: ${errores['max'].max}`;
  return 'Valor no válido';
}

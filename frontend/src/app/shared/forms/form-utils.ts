import { DestroyRef, inject, signal, type Signal } from '@angular/core';
import type { AbstractControl } from '@angular/forms';
import { filter, firstValueFrom } from 'rxjs';
import { ApiError } from '../../core/models';
import { mensajeDe } from './validadores';

/**
 * Contador que avanza con cada evento del control (valor, estado, touched,
 * pristine, submit). Leerlo dentro de un `computed()` lo hace reactivo a los
 * formularios reactivos en una app zoneless con OnPush.
 * Debe llamarse en contexto de inyección (constructor / inicializador de campo).
 */
export function pulsoDe(control: AbstractControl): Signal<number> {
  const pulso = signal(0);
  const sub = control.events.subscribe(() => pulso.update((n) => n + 1));
  inject(DestroyRef).onDestroy(() => sub.unsubscribe());
  return pulso.asReadonly();
}

/** Espera a que terminen los validadores asíncronos (p. ej. referencia única) antes de decidir si guardar. */
export async function esperarValidacion(control: AbstractControl): Promise<void> {
  if (!control.pending) return;
  await firstValueFrom(control.statusChanges.pipe(filter((s) => s !== 'PENDING')));
}

/** Campo que participa en el resumen de errores: id del input (para el enlace) + etiqueta legible. */
export interface DefCampo {
  id: string;
  etiqueta: string;
  control: AbstractControl;
}

export interface ErrorResumen {
  id: string;
  etiqueta: string;
  mensaje: string;
}

/** Errores visibles para el resumen (controles habilitados e inválidos). */
export function erroresDe(campos: readonly DefCampo[]): ErrorResumen[] {
  return campos
    .filter((c) => c.control.enabled && c.control.invalid)
    .map((c) => ({ id: c.id, etiqueta: c.etiqueta, mensaje: mensajeDe(c.control.errors) ?? 'Valor no válido' }));
}

/**
 * Lleva los errores del backend al formulario:
 * - 400 VALIDATION_ERROR → `details[{campo, mensaje}]` sobre cada control ("precio.venta" → control).
 * - 409 DUPLICATE → `details{campo}` sobre el control del campo duplicado.
 * Devuelve cuántos se asociaron a un campo y los mensajes que quedaron sueltos
 * (si no se asoció ninguno, el mensaje general del error).
 */
export function aplicarErroresServidor(
  controles: Record<string, AbstractControl | undefined>,
  e: unknown,
): { asignados: number; sueltos: string[] } {
  if (!(e instanceof ApiError)) return { asignados: 0, sueltos: ['Error inesperado al guardar.'] };
  const sueltos: string[] = [];
  let asignados = 0;
  const marcar = (campo: string, mensaje: string) => {
    const control = controles[campo];
    if (control) {
      // Sin { emitEvent } por defecto → el resumen y app-campo se enteran del error.
      control.setErrors({ ...(control.errors ?? {}), servidor: mensaje });
      control.markAsTouched();
      asignados++;
    } else {
      sueltos.push(`${campo}: ${mensaje}`);
    }
  };

  const porCampo = e.erroresPorCampo;
  if (Object.keys(porCampo).length) {
    for (const [campo, mensaje] of Object.entries(porCampo)) marcar(campo, mensaje);
  } else if (e.status === 409 && e.details && typeof e.details === 'object' && 'campo' in e.details) {
    marcar(String((e.details as { campo: unknown }).campo), e.message);
  }
  if (!asignados && !sueltos.length) sueltos.push(e.message);
  return { asignados, sueltos };
}

/** Enfoca y desplaza hasta un campo por id (enlaces del resumen de errores). */
export function enfocarCampo(id: string): void {
  const el = document.getElementById(id);
  if (!el) return;
  el.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'center' });
  el.focus({ preventScroll: true });
}

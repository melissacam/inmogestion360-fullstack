import { inject } from '@angular/core';
import type { CanDeactivateFn } from '@angular/router';
import { ConfirmService } from '../../core/services/confirm.service';

export interface ConCambiosPendientes {
  tieneCambiosSinGuardar(): boolean;
}

/** Pide confirmación (diálogo propio) antes de abandonar un formulario con cambios. */
export const salirSinGuardarGuard: CanDeactivateFn<ConCambiosPendientes> = (componente) => {
  if (!componente.tieneCambiosSinGuardar()) return true;
  return inject(ConfirmService).preguntar({
    titulo: '¿Descartar los cambios?',
    mensaje: 'Hay cambios sin guardar en el formulario. Si sales ahora se perderán.',
    confirmar: 'Descartar',
    cancelar: 'Seguir editando',
    tono: 'danger',
  });
};

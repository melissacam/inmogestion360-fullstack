import { ChangeDetectionStrategy, Component, ElementRef, effect, inject, viewChild } from '@angular/core';
import { VisitaAccion } from './visita-accion';
import { VisitaForm } from './visita-form';
import { VisitasUi } from './visitas-ui.service';

/**
 * Aloja los diálogos de la agenda (<dialog> nativo: foco atrapado, Esc, fondo inerte).
 * El contenido se crea con cada apertura (@if), así cada formulario empieza limpio.
 */
@Component({
  selector: 'app-visitas-dialogos',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [VisitaForm, VisitaAccion],
  template: `
    <dialog #dlgForm class="modal modal--ancho" aria-labelledby="vf-titulo" (cancel)="cancelar($event, 'form')" (click)="fondo($event, 'form')">
      @if (ui.formulario(); as s) {
        <app-visita-form [solicitud]="s" (cerrar)="ui.cerrarFormulario()" />
      }
    </dialog>
    <dialog #dlgAccion class="modal" aria-labelledby="va-titulo" (cancel)="cancelar($event, 'accion')" (click)="fondo($event, 'accion')">
      @if (ui.accion(); as s) {
        <app-visita-accion [solicitud]="s" (cerrar)="ui.cerrarAccion()" />
      }
    </dialog>
  `,
})
export class VisitasDialogos {
  protected readonly ui = inject(VisitasUi);
  private readonly dlgForm = viewChild.required<ElementRef<HTMLDialogElement>>('dlgForm');
  private readonly dlgAccion = viewChild.required<ElementRef<HTMLDialogElement>>('dlgAccion');

  constructor() {
    effect(() => sincronizar(this.dlgForm().nativeElement, !!this.ui.formulario()));
    effect(() => sincronizar(this.dlgAccion().nativeElement, !!this.ui.accion()));
  }

  protected cancelar(e: Event, cual: 'form' | 'accion'): void {
    e.preventDefault();
    this.cerrar(cual);
  }

  /** Clic sobre el fondo (fuera del panel) = cerrar. */
  protected fondo(e: MouseEvent, cual: 'form' | 'accion'): void {
    const dlg = (cual === 'form' ? this.dlgForm() : this.dlgAccion()).nativeElement;
    if (e.target === dlg) this.cerrar(cual);
  }

  private cerrar(cual: 'form' | 'accion'): void {
    // No se cierra a mitad de un guardado.
    const dlg = (cual === 'form' ? this.dlgForm() : this.dlgAccion()).nativeElement;
    if (dlg.querySelector('[aria-busy="true"]')) return;
    if (cual === 'form') this.ui.cerrarFormulario();
    else this.ui.cerrarAccion();
  }
}

function sincronizar(dialogo: HTMLDialogElement, abierto: boolean): void {
  if (abierto && !dialogo.open) dialogo.showModal();
  else if (!abierto && dialogo.open) dialogo.close();
}

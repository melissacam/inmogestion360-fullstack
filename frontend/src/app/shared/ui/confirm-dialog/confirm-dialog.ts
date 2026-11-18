import { ChangeDetectionStrategy, Component, effect, inject, viewChild, type ElementRef } from '@angular/core';
import { ConfirmService } from '../../../core/services/confirm.service';
import { Icon } from '../icon/icon';

/**
 * Diálogo de confirmación modal. Usa <dialog> nativo: foco atrapado, Esc para
 * cancelar y fondo inerte sin código extra (accesibilidad).
 */
@Component({
  selector: 'app-confirm-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  template: `
    <dialog #dlg class="dialog" aria-labelledby="confirm-titulo" aria-describedby="confirm-mensaje" (cancel)="responder($event, false)" (click)="clickFondo($event)">
      @if (confirm.solicitud(); as s) {
        <div class="dialog__panel">
          <div class="dialog__icon" [class.is-danger]="s.tono === 'danger'">
            <app-icon [name]="s.tono === 'danger' ? 'alert-triangle' : 'info'" />
          </div>
          <h2 id="confirm-titulo">{{ s.titulo }}</h2>
          <p id="confirm-mensaje">{{ s.mensaje }}</p>
          <div class="dialog__actions">
            <button type="button" class="btn" (click)="responder($event, false)">{{ s.cancelar }}</button>
            <button type="button" class="btn" [class.btn--danger]="s.tono === 'danger'" [class.btn--primary]="s.tono !== 'danger'" (click)="responder($event, true)" autofocus>
              {{ s.confirmar }}
            </button>
          </div>
        </div>
      }
    </dialog>
  `,
  styleUrl: './confirm-dialog.scss',
})
export class ConfirmDialog {
  protected readonly confirm = inject(ConfirmService);
  private readonly dlg = viewChild.required<ElementRef<HTMLDialogElement>>('dlg');

  constructor() {
    effect(() => {
      const dialogo = this.dlg().nativeElement;
      if (this.confirm.solicitud() && !dialogo.open) dialogo.showModal();
      else if (!this.confirm.solicitud() && dialogo.open) dialogo.close();
    });
  }

  protected responder(evento: Event, respuesta: boolean): void {
    evento.preventDefault();
    this.confirm.responder(respuesta);
  }

  /** Click fuera del panel (sobre el backdrop) = cancelar. */
  protected clickFondo(evento: MouseEvent): void {
    if (evento.target === this.dlg().nativeElement) this.responder(evento, false);
  }
}

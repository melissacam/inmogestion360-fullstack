import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ToastService, type TipoToast } from '../../../core/services/toast.service';
import { Icon, type NombreIcono } from '../icon/icon';

const ICONO: Record<TipoToast, NombreIcono> = {
  success: 'check-circle',
  error: 'alert-circle',
  warning: 'alert-triangle',
  info: 'info',
};

@Component({
  selector: 'app-toast-container',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  template: `
    <div class="toasts" aria-live="polite" aria-relevant="additions">
      @for (t of toasts.toasts(); track t.id) {
        <div class="toast toast--{{ t.tipo }}" [attr.role]="t.tipo === 'error' ? 'alert' : 'status'">
          <app-icon class="toast__icon" [name]="icono[t.tipo]" />
          <div class="toast__body">
            @if (t.titulo) {
              <strong>{{ t.titulo }}</strong>
            }
            <p>{{ t.mensaje }}</p>
          </div>
          <button type="button" class="icon-btn toast__close" aria-label="Cerrar notificación" (click)="toasts.cerrar(t.id)">
            <app-icon name="x" />
          </button>
        </div>
      }
    </div>
  `,
  styleUrl: './toast-container.scss',
})
export class ToastContainer {
  protected readonly toasts = inject(ToastService);
  protected readonly icono = ICONO;
}

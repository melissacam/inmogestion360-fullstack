import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { ApiError, ETIQUETA_ESTADO_VISITA, TONO_ESTADO_VISITA } from '../../core/models';
import { ToastService } from '../../core/services/toast.service';
import { AgendaService } from '../../core/state/agenda.service';
import { DatosService } from '../../core/state/datos.service';
import { fechaLocal } from '../../core/utils/agenda';
import { Campo } from '../../shared/forms/campo';
import { V } from '../../shared/forms/validadores';
import { Icon } from '../../shared/ui/icon/icon';
import type { SolicitudAccion } from './visitas-ui.service';

const TEXTO_ESTRELLAS = ['', 'Muy poco interesado', 'Poco interesado', 'Interesado', 'Muy interesado', 'Quiere cerrar trato'];

/**
 * Diálogo de cierre de una visita:
 *  - Cancelar: confirmación + motivo opcional (PATCH /visitas/:id/cancelar).
 *  - Marcar como realizada: impresión del cliente OBLIGATORIA + calificación 1–5 opcional
 *    (PATCH /visitas/:id/estado). Sólo para visitas activas cuya fecha + hora ya llegó.
 */
@Component({
  selector: 'app-visita-accion',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, DatePipe, Campo, Icon],
  template: `
    <form class="modal__panel va" [formGroup]="form" (ngSubmit)="confirmar()" novalidate [attr.aria-busy]="enviando()">
      <header class="modal__head">
        <div class="modal__icon" [class.modal__icon--danger]="esCancelar()" [class.modal__icon--success]="!esCancelar()">
          <app-icon [name]="esCancelar() ? 'calendar-x' : 'check-circle'" />
        </div>
        <div>
          <span class="eyebrow">{{ esCancelar() ? 'Confirmar cancelación' : 'Cerrar visita' }}</span>
          <h2 id="va-titulo">{{ esCancelar() ? '¿Cancelar esta visita?' : 'Marcar como realizada' }}</h2>
          <p>{{ esCancelar() ? 'La franja quedará libre para otras visitas. Esta acción no se puede deshacer.' : 'Registra la impresión del cliente tras la visita.' }}</p>
        </div>
      </header>

      @if (fila(); as f) {
        <section class="va-resumen" aria-label="Visita">
          <div class="va-resumen__fecha">
            <strong>{{ fechaLocal(f.v.fecha) | date: 'd MMM' }}</strong>
            <span class="num">{{ f.v.hora }}</span>
          </div>
          <div class="va-resumen__txt">
            <strong>{{ f.cliente?.nombre ?? 'Cliente eliminado' }}</strong>
            <small>{{ f.inmueble.referencia }} · {{ f.inmueble.direccion }}</small>
          </div>
          <span class="badge" [class]="'badge--' + tono[f.v.estado]">{{ etiqueta[f.v.estado] }}</span>
        </section>

        @if (bloqueo(); as b) {
          <p class="callout callout--warning" role="alert"><app-icon name="alert-circle" />{{ b }}</p>
        }

        @if (esCancelar()) {
          <app-campo para="va-motivo" etiqueta="Motivo de la cancelación" [control]="form.controls.motivo" ayuda="Opcional · se guarda en el historial de la visita">
            <textarea id="va-motivo" class="textarea" formControlName="motivo" rows="3" placeholder="Ej. el cliente viajó por trabajo"></textarea>
          </app-campo>
        } @else {
          <app-campo para="va-comentario" etiqueta="Impresión del cliente" [control]="form.controls.comentario" obligatorio ayuda="Qué le pareció el inmueble, dudas, próximos pasos…">
            <textarea id="va-comentario" class="textarea" formControlName="comentario" rows="4" placeholder="Ej. le gustó la distribución; pide revisar el precio"></textarea>
          </app-campo>

          <fieldset class="va-estrellas">
            <legend class="field__label">Calificación <span class="muted">(opcional)</span></legend>
            <div class="va-estrellas__fila" role="radiogroup" aria-label="Calificación de 1 a 5 estrellas">
              @for (n of [1, 2, 3, 4, 5]; track n) {
                <label class="va-estrella" [class.is-on]="n <= (vista() ?? form.controls.calificacion.value ?? 0)" (mouseenter)="vista.set(n)" (mouseleave)="vista.set(null)">
                  <input type="radio" name="calificacion" [value]="n" [attr.data-estrellas]="n" formControlName="calificacion" [attr.aria-label]="n + (n === 1 ? ' estrella' : ' estrellas') + ': ' + textoEstrellas[n]" />
                  <app-icon name="star" />
                </label>
              }
              <span class="va-estrellas__txt" aria-live="polite">{{ textoEstrellas[vista() ?? form.controls.calificacion.value ?? 0] || 'Sin calificar' }}</span>
              @if (form.controls.calificacion.value) {
                <button type="button" class="btn btn--ghost btn--sm" (click)="form.controls.calificacion.setValue(null)">Quitar</button>
              }
            </div>
          </fieldset>
        }
      } @else {
        <p class="callout callout--danger" role="alert"><app-icon name="alert-circle" />La visita ya no existe.</p>
      }

      @if (errorEnvio(); as err) {
        <p class="callout callout--danger" role="alert"><app-icon name="alert-triangle" />{{ err }}</p>
      }

      <div class="modal__actions">
        <button type="button" class="btn" (click)="cerrar.emit()" [disabled]="enviando()">{{ esCancelar() ? 'Volver' : 'Cancelar' }}</button>
        <button type="submit" class="btn" [class.btn--danger]="esCancelar()" [class.btn--primary]="!esCancelar()" [disabled]="enviando() || !!bloqueo() || !fila() || datos.soloLectura()">
          @if (enviando()) {
            <span class="spinner" aria-hidden="true"></span> Guardando…
          } @else {
            <app-icon [name]="esCancelar() ? 'calendar-x' : 'check'" /> {{ esCancelar() ? 'Cancelar visita' : 'Marcar como realizada' }}
          }
        </button>
      </div>
    </form>
  `,
  styles: `
    @use 'mixins' as *;
    :host {
      display: block;
    }
    .va-resumen {
      display: flex;
      align-items: center;
      gap: var(--s-4);
      padding: var(--s-3) var(--s-4);
      border-radius: var(--r-md);
      background: var(--c-surface);
      border: 1px solid var(--c-border);
    }
    .va-resumen__fecha {
      display: flex;
      flex-direction: column;
      align-items: center;
      min-width: 58px;
      padding: 6px 8px;
      border-radius: var(--r-sm);
      background: var(--c-accent-soft);
      color: var(--c-accent-strong);
      strong {
        font-size: var(--fs-sm);
      }
      span {
        font-size: var(--fs-xs);
        font-weight: 600;
      }
    }
    .va-resumen__txt {
      flex: 1;
      min-width: 0;
      strong {
        display: block;
        font-size: var(--fs-sm);
      }
      small {
        display: block;
        font-size: var(--fs-xs);
        color: var(--c-text-2);
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
    }
    .va-estrellas {
      border: 0;
      margin: 0;
      padding: 0;
      legend {
        padding: 0;
        margin-bottom: 6px;
      }
    }
    .va-estrellas__fila {
      display: flex;
      align-items: center;
      gap: 2px;
      flex-wrap: wrap;
    }
    .va-estrella {
      position: relative;
      display: grid;
      place-items: center;
      width: 40px;
      height: 40px;
      border-radius: var(--r-pill);
      color: var(--c-border-strong);
      cursor: pointer;
      transition:
        color var(--dur) var(--ease),
        transform var(--dur) var(--ease);
      input {
        position: absolute;
        inset: 0;
        opacity: 0;
        margin: 0;
        cursor: pointer;
      }
      app-icon {
        width: 26px;
        height: 26px;
      }
      &.is-on {
        color: var(--c-warning);
        app-icon {
          fill: currentColor;
        }
      }
      &:has(input:focus-visible) {
        @include focus-ring;
      }
      &:active {
        transform: scale(0.9);
      }
    }
    .va-estrellas__txt {
      margin: 0 var(--s-2);
      font-size: var(--fs-sm);
      color: var(--c-text-2);
    }
  `,
})
export class VisitaAccion {
  readonly solicitud = input.required<SolicitudAccion>();
  readonly cerrar = output<void>();

  protected readonly datos = inject(DatosService);
  private readonly agenda = inject(AgendaService);
  private readonly toast = inject(ToastService);

  protected readonly etiqueta = ETIQUETA_ESTADO_VISITA;
  protected readonly tono = TONO_ESTADO_VISITA;
  protected readonly textoEstrellas = TEXTO_ESTRELLAS;
  protected readonly fechaLocal = fechaLocal;

  protected readonly esCancelar = computed(() => this.solicitud().tipo === 'cancelar');
  protected readonly fila = computed(() => this.agenda.fila(this.solicitud().visitaId));
  /** Estrellas resaltadas al pasar el cursor (vista previa). */
  protected readonly vista = signal<number | null>(null);
  protected readonly enviando = signal(false);
  protected readonly errorEnvio = signal<string | null>(null);

  /** Motivo por el que la acción no está permitida (también lo valida el backend). */
  protected readonly bloqueo = computed(() => {
    const f = this.fila();
    if (!f) return null;
    if (!f.activa) return `La visita ya está ${this.etiqueta[f.v.estado].toLowerCase()}.`;
    if (!this.esCancelar() && !f.puedeRealizar) {
      return `Sólo puede marcarse como realizada a partir de la fecha y hora de la visita (${f.v.fecha} ${f.v.hora}).`;
    }
    return null;
  });

  protected readonly form = new FormGroup({
    motivo: new FormControl('', { nonNullable: true, validators: V.maxLongitud(500) }),
    comentario: new FormControl('', { nonNullable: true, validators: [V.requerido('Escribe la impresión del cliente: es obligatoria'), V.maxLongitud(1000)] }),
    calificacion: new FormControl<number | null>(null),
  });

  protected async confirmar(): Promise<void> {
    const f = this.fila();
    if (!f || this.enviando() || this.bloqueo()) return;
    const c = this.form.controls;
    if (!this.esCancelar()) {
      c.comentario.markAsTouched();
      if (c.comentario.invalid) {
        document.getElementById('va-comentario')?.focus();
        return;
      }
    } else if (c.motivo.invalid) {
      c.motivo.markAsTouched();
      return;
    }

    this.enviando.set(true);
    this.errorEnvio.set(null);
    const quien = f.cliente?.nombre ?? 'el cliente';
    try {
      if (this.esCancelar()) {
        await this.datos.visitas.cancelar(f.v._id, c.motivo.value.trim(), { silencioso: true });
        this.toast.success(`Se canceló la visita de ${quien} a ${f.inmueble.referencia}.`, 'Visita cancelada');
      } else {
        await this.datos.visitas.marcarRealizada(f.v._id, c.comentario.value.trim(), c.calificacion.value, { silencioso: true });
        this.toast.success(`Impresión de ${quien} registrada.`, 'Visita realizada');
      }
      this.cerrar.emit();
    } catch (e) {
      this.errorEnvio.set(e instanceof ApiError ? e.message : 'No se pudo completar la operación.');
    } finally {
      this.enviando.set(false);
    }
  }
}

import { ChangeDetectionStrategy, Component, ElementRef, afterRenderEffect, booleanAttribute, computed, effect, inject, input, signal } from '@angular/core';
import type { AbstractControl } from '@angular/forms';
import { Icon } from '../ui/icon/icon';
import { mensajeDe } from './validadores';

/**
 * Envoltorio de un campo de formulario: <label for> asociado, el input proyectado,
 * y debajo UN mensaje (error › "verificando…" › confirmación › ayuda).
 *
 * - El error se muestra cuando el control está `touched` (al salir del campo o al
 *   intentar guardar, que marca todo como touched).
 * - Conecta `aria-invalid` y `aria-describedby` en el input proyectado (id = `para`).
 */
@Component({
  selector: 'app-campo',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  host: {
    class: 'field',
    '[class.field--doble]': "ancho() === 'doble'",
    '[class.field--completo]': "ancho() === 'completo'",
    '[class.is-invalid]': 'mensaje() !== null',
    '[class.is-disabled]': 'deshabilitado()',
  },
  template: `
    <label class="field__label" [for]="para()">
      {{ etiqueta() }}
      @if (obligatorio() && !deshabilitado()) {
        <span class="field__req" aria-hidden="true">*</span>
      }
    </label>
    <ng-content />
    <div class="field__msg" [id]="idMensaje()" aria-live="polite">
      @if (mensaje(); as m) {
        <p class="field__error"><app-icon name="alert-circle" />{{ m }}</p>
      } @else if (verificando()) {
        <p class="field__status"><span class="spinner" aria-hidden="true"></span>{{ textoVerificando() }}</p>
      } @else if (confirmado()) {
        <p class="field__ok"><app-icon name="check-circle" />{{ mensajeOk() }}</p>
      } @else if (ayuda()) {
        <p class="field__hint">{{ ayuda() }}</p>
      }
    </div>
  `,
})
export class Campo {
  /** id del input proyectado (también enlaza el resumen de errores). */
  readonly para = input.required<string>();
  readonly etiqueta = input.required<string>();
  readonly control = input.required<AbstractControl>();
  readonly ayuda = input<string>();
  readonly obligatorio = input(false, { transform: booleanAttribute });
  readonly ancho = input<'normal' | 'doble' | 'completo'>('normal');
  readonly textoVerificando = input('Verificando…');
  /** Mensaje cuando el valor es válido tras editarlo (p. ej. "Referencia disponible"). */
  readonly mensajeOk = input<string>();

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  /** Avanza con cada evento del control → hace reactivos los computed de abajo. */
  private readonly pulso = signal(0);

  protected readonly idMensaje = computed(() => `${this.para()}-msg`);

  protected readonly mensaje = computed(() => {
    this.pulso();
    const c = this.control();
    return c.enabled && c.touched && c.invalid ? mensajeDe(c.errors) : null;
  });

  protected readonly verificando = computed(() => {
    this.pulso();
    return this.control().pending;
  });

  protected readonly confirmado = computed(() => {
    this.pulso();
    const c = this.control();
    return !!this.mensajeOk() && c.enabled && c.dirty && c.valid && !!String(c.value ?? '').trim();
  });

  protected readonly deshabilitado = computed(() => {
    this.pulso();
    return this.control().disabled;
  });

  constructor() {
    effect((onCleanup) => {
      const sub = this.control().events.subscribe(() => this.pulso.update((n) => n + 1));
      this.pulso.update((n) => n + 1);
      onCleanup(() => sub.unsubscribe());
    });

    // Accesibilidad: el input proyectado describe su estado a lectores de pantalla.
    afterRenderEffect(() => {
      const input = this.host.nativeElement.querySelector<HTMLElement>(`#${CSS.escape(this.para())}`);
      if (!input) return;
      input.setAttribute('aria-describedby', this.idMensaje());
      if (this.mensaje()) input.setAttribute('aria-invalid', 'true');
      else input.removeAttribute('aria-invalid');
      if (this.obligatorio()) input.setAttribute('aria-required', 'true');
    });
  }
}

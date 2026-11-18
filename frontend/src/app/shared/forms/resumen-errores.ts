import { ChangeDetectionStrategy, Component, ElementRef, effect, input, viewChild } from '@angular/core';
import { Icon } from '../ui/icon/icon';
import { enfocarCampo, type ErrorResumen } from './form-utils';

/**
 * Resumen de errores que aparece al intentar guardar un formulario inválido.
 * Cada error es un enlace que lleva al campo. Recibe el foco al aparecer
 * (patrón accesible "error summary").
 */
@Component({
  selector: 'app-resumen-errores',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  template: `
    @if (visible() && (errores().length || generales().length)) {
      <section #caja class="resumen" role="alert" aria-labelledby="resumen-titulo" tabindex="-1">
        <div class="resumen__icon"><app-icon name="alert-triangle" /></div>
        <div class="resumen__body">
          <h2 id="resumen-titulo">
            @if (errores().length) {
              Revisa {{ errores().length }} {{ errores().length === 1 ? 'campo' : 'campos' }} antes de guardar
            } @else {
              No se pudo guardar
            }
          </h2>
          @for (g of generales(); track g) {
            <p class="resumen__general">{{ g }}</p>
          }
          @if (errores().length) {
            <ul>
              @for (e of errores(); track e.id) {
                <li>
                  <a [href]="'#' + e.id" (click)="ir($event, e.id)"><strong>{{ e.etiqueta }}:</strong> {{ e.mensaje }}</a>
                </li>
              }
            </ul>
          }
        </div>
      </section>
    }
  `,
  styles: `
    .resumen {
      display: flex;
      gap: var(--s-4);
      padding: var(--s-5);
      margin-bottom: var(--s-6);
      border-radius: var(--r-lg);
      background: var(--c-danger-bg);
      color: var(--c-danger-text);
      border: 1px solid color-mix(in srgb, var(--c-danger) 35%, transparent);
      outline: none;
      animation: entrar var(--dur-slow) var(--ease);
    }
    .resumen:focus-visible {
      box-shadow: 0 0 0 4px color-mix(in srgb, var(--c-danger) 30%, transparent);
    }
    .resumen__icon app-icon {
      width: 24px;
      height: 24px;
    }
    h2 {
      font-size: var(--fs-md);
      color: inherit;
    }
    .resumen__general {
      margin-top: var(--s-2);
    }
    ul {
      margin: var(--s-3) 0 0;
      padding-left: 1.1em;
      display: grid;
      gap: 4px;
    }
    a {
      color: inherit;
      text-decoration: underline;
      text-underline-offset: 3px;
      text-decoration-color: color-mix(in srgb, currentColor 40%, transparent);
    }
    @keyframes entrar {
      from {
        opacity: 0;
        transform: translateY(-4px);
      }
    }
  `,
})
export class ResumenErrores {
  readonly errores = input.required<readonly ErrorResumen[]>();
  /** Mensajes del servidor no asociables a un campo. */
  readonly generales = input<readonly string[]>([]);
  readonly visible = input(false);
  /** Cambia en cada intento de guardar → vuelve a enfocar el resumen. */
  readonly intento = input(0);

  private readonly caja = viewChild<ElementRef<HTMLElement>>('caja');

  constructor() {
    effect(() => {
      this.intento();
      const el = this.caja()?.nativeElement;
      if (el && this.visible()) {
        el.focus({ preventScroll: true });
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    });
  }

  protected ir(evento: Event, id: string): void {
    evento.preventDefault();
    enfocarCampo(id);
  }
}

import { ChangeDetectionStrategy, Component, computed, forwardRef, input, signal } from '@angular/core';
import { NG_VALUE_ACCESSOR, type ControlValueAccessor } from '@angular/forms';
import type { EstadoFranja, FranjaDia } from '../../core/models';

export const ETIQUETA_FRANJA: Record<EstadoFranja, string> = {
  libre: 'Libre',
  ocupada: 'Ocupada',
  cliente: 'Cliente ocupado',
  actual: 'Actual',
  pasada: 'Pasada',
  fuera: 'No disponible',
};

/** Las ocupadas se pueden elegir a propósito: el backend responde 409 y el formulario lo muestra. */
const SELECCIONABLES: readonly EstadoFranja[] = ['libre', 'ocupada', 'cliente'];

/**
 * Selector de franjas de 30 min (08:00–17:30) como grupo de radios accesible.
 * Cada franja muestra su estado según GET /visitas/disponibilidad (sin hora).
 * ControlValueAccessor: el valor es la hora "HH:mm" elegida.
 */
@Component({
  selector: 'app-franjas-selector',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => FranjasSelector), multi: true }],
  host: { '[class.is-loading]': 'cargando()' },
  template: `
    <div class="fr__grid" role="radiogroup" [attr.aria-labelledby]="etiquetadoPor()" [attr.aria-describedby]="descritoPor()" [attr.aria-busy]="cargando()">
      @for (f of franjas(); track f.hora) {
        <label class="fr__item" [class]="'fr__item--' + f.estado" [class.is-selected]="valor() === f.hora" [title]="f.mensaje">
          <input
            type="radio"
            [name]="nombre()"
            [value]="f.hora"
            [checked]="valor() === f.hora"
            [disabled]="deshabilitado() || !seleccionable(f.estado)"
            (change)="elegir(f.hora)"
            [attr.aria-label]="f.hora + ': ' + etiqueta[f.estado] + (f.estado === 'libre' ? '' : ' — ' + f.mensaje)"
          />
          <span class="fr__hora num">{{ f.hora }}</span>
          <span class="fr__estado">{{ etiqueta[f.estado] }}</span>
        </label>
      }
    </div>
    <ul class="fr__leyenda" aria-label="Resumen de franjas">
      @for (l of leyenda(); track l.estado) {
        <li><span class="fr__punto" [class]="'fr__punto--' + l.estado" aria-hidden="true"></span>{{ etiqueta[l.estado] }} <span class="num">{{ l.n }}</span></li>
      }
    </ul>
  `,
  styles: `
    @use 'mixins' as *;
    :host {
      display: block;
      transition: opacity var(--dur) var(--ease);
    }
    :host(.is-loading) {
      opacity: 0.55;
      pointer-events: none;
    }
    .fr__grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(78px, 1fr));
      gap: var(--s-2);
      @include mobile {
        grid-template-columns: repeat(4, minmax(0, 1fr));
      }
    }
    .fr__item {
      position: relative;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 1px;
      padding: 8px 4px;
      border-radius: var(--r-sm);
      border: 1px solid var(--c-border-strong);
      background: var(--c-surface);
      cursor: pointer;
      transition:
        background-color var(--dur) var(--ease),
        border-color var(--dur) var(--ease),
        transform var(--dur) var(--ease),
        box-shadow var(--dur) var(--ease);
      input {
        position: absolute;
        inset: 0;
        opacity: 0;
        margin: 0;
        cursor: inherit;
      }
      &:has(input:focus-visible) {
        @include focus-ring;
      }
      @media (hover: hover) {
        &:hover:not(:has(input:disabled)) {
          transform: translateY(-1px);
          box-shadow: var(--shadow-md);
        }
      }
    }
    .fr__hora {
      font-size: var(--fs-sm);
      font-weight: 650;
    }
    .fr__estado {
      font-size: 10.5px;
      font-weight: 600;
      letter-spacing: 0.01em;
      white-space: nowrap;
    }

    .fr__item--libre {
      background: var(--c-success-bg);
      border-color: transparent;
      .fr__estado {
        color: var(--c-success-text);
      }
    }
    .fr__item--ocupada,
    .fr__item--cliente {
      background: repeating-linear-gradient(135deg, var(--c-danger-bg) 0 6px, transparent 6px 12px), var(--c-surface);
      border-color: color-mix(in srgb, var(--c-danger) 45%, transparent);
      .fr__hora {
        text-decoration: line-through;
        text-decoration-color: var(--c-danger);
      }
      .fr__estado {
        color: var(--c-danger-text);
      }
    }
    .fr__item--cliente {
      background: repeating-linear-gradient(135deg, var(--c-warning-bg) 0 6px, transparent 6px 12px), var(--c-surface);
      border-color: color-mix(in srgb, var(--c-warning) 50%, transparent);
      .fr__hora {
        text-decoration-color: var(--c-warning);
      }
      .fr__estado {
        color: var(--c-warning-text);
      }
    }
    .fr__item--actual {
      background: color-mix(in srgb, var(--c-lavender) 22%, var(--c-surface));
      border-style: dashed;
      cursor: not-allowed;
      .fr__estado {
        color: var(--c-text-2);
      }
    }
    .fr__item--pasada,
    .fr__item--fuera {
      background: var(--c-surface-sunken);
      border-color: transparent;
      color: var(--c-text-3);
      cursor: not-allowed;
    }
    .fr__item.is-selected {
      background: var(--c-accent-strong);
      border-color: var(--c-accent-strong);
      color: var(--c-on-accent);
      box-shadow: 0 0 0 4px var(--c-accent-soft);
      .fr__estado {
        color: inherit;
        opacity: 0.9;
      }
    }
    .fr__item--ocupada.is-selected,
    .fr__item--cliente.is-selected {
      background: var(--c-danger);
      border-color: var(--c-danger);
      color: #fff;
      box-shadow: 0 0 0 4px var(--c-danger-bg);
      .fr__hora {
        text-decoration-color: #fff;
      }
    }

    .fr__leyenda {
      display: flex;
      flex-wrap: wrap;
      gap: var(--s-2) var(--s-4);
      margin: var(--s-3) 0 0;
      padding: 0;
      list-style: none;
      font-size: var(--fs-xs);
      color: var(--c-text-2);
      li {
        display: inline-flex;
        align-items: center;
        gap: 6px;
      }
    }
    .fr__punto {
      width: 10px;
      height: 10px;
      border-radius: 3px;
      &--libre {
        background: var(--c-success);
      }
      &--ocupada {
        background: var(--c-danger);
      }
      &--cliente {
        background: var(--c-warning);
      }
      &--actual {
        background: var(--c-lavender);
      }
      &--pasada,
      &--fuera {
        background: var(--c-border-strong);
      }
    }
  `,
})
export class FranjasSelector implements ControlValueAccessor {
  readonly franjas = input.required<readonly FranjaDia[]>();
  readonly cargando = input(false);
  /** Nombre del grupo de radios. */
  readonly nombre = input('franja');
  readonly etiquetadoPor = input<string>();
  readonly descritoPor = input<string>();

  protected readonly etiqueta = ETIQUETA_FRANJA;
  protected readonly valor = signal<string | null>(null);
  protected readonly deshabilitado = signal(false);

  private onChange: (v: string | null) => void = () => undefined;
  private onTouched: () => void = () => undefined;

  protected readonly leyenda = computed(() => {
    const conteo = new Map<EstadoFranja, number>();
    for (const f of this.franjas()) conteo.set(f.estado, (conteo.get(f.estado) ?? 0) + 1);
    return (Object.keys(ETIQUETA_FRANJA) as EstadoFranja[]).filter((e) => conteo.has(e)).map((estado) => ({ estado, n: conteo.get(estado)! }));
  });

  protected seleccionable(e: EstadoFranja): boolean {
    return SELECCIONABLES.includes(e);
  }

  protected elegir(hora: string): void {
    this.valor.set(hora);
    this.onChange(hora);
    this.onTouched();
  }

  writeValue(v: string | null): void {
    this.valor.set(v ?? null);
  }
  registerOnChange(fn: (v: string | null) => void): void {
    this.onChange = fn;
  }
  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }
  setDisabledState(d: boolean): void {
    this.deshabilitado.set(d);
  }
}

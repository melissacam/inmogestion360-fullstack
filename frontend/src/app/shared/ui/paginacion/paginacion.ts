import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { Icon } from '../icon/icon';

type Item = { tipo: 'pagina'; n: number } | { tipo: 'hueco'; clave: string };

/**
 * Paginación accesible: "Mostrando 1–6 de 18", anterior/siguiente, números de página
 * (con elipsis si son muchas) y selector de elementos por página.
 * Es presentacional: emite los cambios y el store decide.
 */
@Component({
  selector: 'app-paginacion',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  template: `
    <nav class="pg" aria-label="Paginación">
      <p class="pg__info num" aria-live="polite">
        Mostrando <strong>{{ desde() }}–{{ hasta() }}</strong> de <strong>{{ total() }}</strong>
      </p>

      <div class="pg__pages">
        <button type="button" class="icon-btn" [disabled]="pagina() <= 1" (click)="paginaCambiada.emit(pagina() - 1)" aria-label="Página anterior">
          <app-icon name="chevron-left" />
        </button>
        @for (item of items(); track item.tipo === 'pagina' ? item.n : item.clave) {
          @if (item.tipo === 'pagina') {
            <button
              type="button"
              class="pg__num num"
              [class.is-active]="item.n === pagina()"
              [attr.aria-current]="item.n === pagina() ? 'page' : null"
              [attr.aria-label]="'Página ' + item.n"
              (click)="paginaCambiada.emit(item.n)"
            >
              {{ item.n }}
            </button>
          } @else {
            <span class="pg__gap" aria-hidden="true">…</span>
          }
        }
        <button type="button" class="icon-btn" [disabled]="pagina() >= totalPaginas()" (click)="paginaCambiada.emit(pagina() + 1)" aria-label="Página siguiente">
          <app-icon name="chevron-right" />
        </button>
      </div>

      <label class="pg__size">
        <span>Por página</span>
        <select class="select" [value]="tamano()" (change)="tamanoCambiado.emit(+$any($event.target).value)">
          @for (t of tamanos(); track t) {
            <option [value]="t" [selected]="t === tamano()">{{ t }}</option>
          }
        </select>
      </label>
    </nav>
  `,
  styles: `
    .pg {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: var(--s-3) var(--s-6);
      flex-wrap: wrap;
      margin-top: var(--s-6);
    }
    .pg__info {
      font-size: var(--fs-sm);
      color: var(--c-text-2);
      strong {
        color: var(--c-text);
        font-weight: 620;
      }
    }
    .pg__pages {
      display: flex;
      align-items: center;
      gap: var(--s-1);
    }
    .pg__num {
      min-width: 38px;
      height: 38px;
      padding: 0 var(--s-2);
      border: 1px solid transparent;
      border-radius: var(--r-pill);
      background: transparent;
      color: var(--c-text-2);
      font-weight: 600;
      transition: background-color var(--dur) var(--ease), color var(--dur) var(--ease);
      &:hover {
        background: var(--c-accent-soft);
        color: var(--c-text);
      }
      &.is-active {
        background: var(--c-accent-strong);
        color: var(--c-on-accent);
      }
    }
    .pg__gap {
      min-width: 24px;
      text-align: center;
      color: var(--c-text-3);
    }
    .icon-btn:disabled {
      opacity: 0.35;
      pointer-events: none;
    }
    .pg__size {
      display: flex;
      align-items: center;
      gap: var(--s-2);
      font-size: var(--fs-sm);
      color: var(--c-text-2);
      .select {
        width: auto;
        min-height: 36px;
        padding: 0 var(--s-8) 0 var(--s-3);
      }
    }
    @media (max-width: 767.98px) {
      .pg {
        justify-content: center;
      }
      .pg__info {
        width: 100%;
        text-align: center;
      }
    }
  `,
})
export class Paginacion {
  readonly pagina = input.required<number>();
  readonly totalPaginas = input.required<number>();
  readonly total = input.required<number>();
  readonly desde = input.required<number>();
  readonly hasta = input.required<number>();
  readonly tamano = input.required<number>();
  readonly tamanos = input<readonly number[]>([6, 12, 24]);

  readonly paginaCambiada = output<number>();
  readonly tamanoCambiado = output<number>();

  /** 1 … 4 5 6 … 12: siempre la primera, la última y las vecinas de la actual. */
  protected readonly items = computed<Item[]>(() => {
    const total = this.totalPaginas();
    const actual = this.pagina();
    const visibles = [...new Set([1, total, actual - 1, actual, actual + 1])].filter((n) => n >= 1 && n <= total).sort((a, b) => a - b);
    const items: Item[] = [];
    visibles.forEach((n, idx) => {
      const anterior = visibles[idx - 1];
      if (anterior !== undefined && n - anterior === 2) items.push({ tipo: 'pagina', n: n - 1 });
      else if (anterior !== undefined && n - anterior > 2) items.push({ tipo: 'hueco', clave: `h${n}` });
      items.push({ tipo: 'pagina', n });
    });
    return items;
  });
}

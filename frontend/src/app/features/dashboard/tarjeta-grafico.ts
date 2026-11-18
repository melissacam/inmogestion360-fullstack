import { ChangeDetectionStrategy, Component, input, signal } from '@angular/core';
import { EmptyState } from '../../shared/ui/empty-state/empty-state';
import { Icon, type NombreIcono } from '../../shared/ui/icon/icon';

export interface TablaGrafico {
  readonly columnas: readonly string[];
  readonly filas: readonly (readonly (string | number)[])[];
  /** Fila final de totales (opcional). */
  readonly total?: readonly (string | number)[];
}

let siguienteId = 0;

/**
 * Tarjeta de un gráfico del dashboard: título, estados «cargando» y «vacío», el gráfico
 * proyectado y el botón «Ver como tabla» (mismos datos en una tabla accesible).
 */
@Component({
  selector: 'app-tarjeta-grafico',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [EmptyState, Icon],
  host: { '[class.tg--ancha]': 'ancha()' },
  template: `
    <section class="tg card" [attr.aria-labelledby]="id + '-t'" [attr.aria-busy]="estado() === 'cargando'">
      <header class="tg__head">
        <span class="tg__icon"><app-icon [name]="icono()" /></span>
        <div class="tg__titulos">
          <h2 [id]="id + '-t'">{{ titulo() }}</h2>
          @if (subtitulo()) {
            <p>{{ subtitulo() }}</p>
          }
        </div>
        @if (estado() === 'ok') {
          <button type="button" class="btn btn--ghost btn--sm tg__tabla-btn" [attr.aria-expanded]="verTabla()" [attr.aria-controls]="id + '-tabla'" (click)="verTabla.set(!verTabla())">
            <app-icon [name]="verTabla() ? 'x' : 'list'" /> {{ verTabla() ? 'Ocultar tabla' : 'Ver como tabla' }}
          </button>
        }
      </header>

      @switch (estado()) {
        @case ('cargando') {
          <div class="tg__skel" aria-label="Cargando gráfico">
            @for (h of [62, 88, 45, 70, 30]; track $index) {
              <span class="skeleton" [style.height.%]="h"></span>
            }
          </div>
        }
        @case ('vacio') {
          <app-empty-state [icono]="icono()" [titulo]="vacioTitulo()" [mensaje]="vacioMensaje()" />
        }
        @default {
          <ng-content />
          @if (verTabla()) {
            <div class="tg__tabla" [id]="id + '-tabla'">
              <table class="tg-tabla">
                <caption class="sr-only">{{ titulo() }} (datos del gráfico)</caption>
                <thead>
                  <tr>
                    @for (c of tabla().columnas; track $index; let primera = $first) {
                      <th scope="col" [class.num]="!primera">{{ c }}</th>
                    }
                  </tr>
                </thead>
                <tbody>
                  @for (f of tabla().filas; track $index) {
                    <tr>
                      @for (v of f; track $index; let primera = $first) {
                        @if (primera) {
                          <th scope="row">{{ v }}</th>
                        } @else {
                          <td class="num">{{ v }}</td>
                        }
                      }
                    </tr>
                  }
                </tbody>
                @if (tabla().total; as t) {
                  <tfoot>
                    <tr>
                      @for (v of t; track $index; let primera = $first) {
                        @if (primera) {
                          <th scope="row">{{ v }}</th>
                        } @else {
                          <td class="num">{{ v }}</td>
                        }
                      }
                    </tr>
                  </tfoot>
                }
              </table>
            </div>
          }
        }
      }
    </section>
  `,
  styles: `
    :host {
      display: block;
      min-width: 0;
    }
    :host(.tg--ancha) {
      grid-column: 1 / -1;
    }
    .tg {
      display: flex;
      flex-direction: column;
      gap: var(--s-4);
      height: 100%;
      padding: var(--s-5);
    }
    .tg__head {
      display: flex;
      align-items: flex-start;
      gap: var(--s-3);
      h2 {
        font-size: var(--fs-md);
      }
      p {
        font-size: var(--fs-xs);
        color: var(--c-text-2);
      }
    }
    .tg__icon {
      display: grid;
      place-items: center;
      flex: none;
      width: 34px;
      height: 34px;
      border-radius: var(--r-sm);
      background: var(--c-accent-soft);
      color: var(--c-accent-strong);
      app-icon {
        width: 17px;
        height: 17px;
      }
    }
    .tg__titulos {
      flex: 1;
      min-width: 0;
    }
    .tg__tabla-btn {
      flex: none;
    }
    .tg__skel {
      display: flex;
      align-items: flex-end;
      gap: var(--s-4);
      height: 240px;
      padding: 0 var(--s-4);
      .skeleton {
        flex: 1;
        border-radius: 8px 8px 4px 4px;
      }
    }
    .tg__tabla {
      overflow-x: auto;
      border-top: 1px solid var(--c-border);
      padding-top: var(--s-3);
    }
    .tg-tabla {
      width: 100%;
      border-collapse: collapse;
      font-size: var(--fs-sm);
      th,
      td {
        padding: 6px var(--s-3);
        border-bottom: 1px solid var(--c-border);
        text-align: left;
        white-space: nowrap;
      }
      thead th {
        font-size: var(--fs-xs);
        font-weight: 650;
        text-transform: uppercase;
        letter-spacing: 0.04em;
        color: var(--c-text-3);
      }
      tbody th {
        font-weight: 560;
      }
      .num {
        text-align: right;
        font-variant-numeric: tabular-nums;
      }
      tfoot th,
      tfoot td {
        font-weight: 700;
        border-bottom: 0;
      }
    }
  `,
})
export class TarjetaGrafico {
  readonly titulo = input.required<string>();
  readonly subtitulo = input<string>();
  readonly icono = input<NombreIcono>('layers');
  readonly estado = input.required<'cargando' | 'vacio' | 'ok'>();
  readonly tabla = input.required<TablaGrafico>();
  readonly vacioTitulo = input('Sin datos todavía');
  readonly vacioMensaje = input<string>();
  /** Ocupa las dos columnas en escritorio. */
  readonly ancha = input(false);

  protected readonly id = `tg-${siguienteId++}`;
  protected readonly verTabla = signal(false);
}

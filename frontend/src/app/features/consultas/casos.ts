import { ChangeDetectionStrategy, Component, inject, output } from '@angular/core';
import { ConsultasStore } from '../../core/state/consultas.store';
import type { IdCaso } from '../../core/utils/consultas';
import { Icon, type NombreIcono } from '../../shared/ui/icon/icon';

export interface CasoDemo {
  readonly id: IdCaso;
  readonly titulo: string;
  readonly resumen: string;
  readonly icono: NombreIcono;
}

/** Los 6 casos de demostración de RF-07. Sus filtros se precargan en ConsultasStore.aplicarCaso(). */
export const CASOS: readonly CasoDemo[] = [
  { id: 1, titulo: 'Casas en venta en Machala', resumen: 'Disponibles, con rango de precio editable', icono: 'home' },
  { id: 2, titulo: 'Villas con equipamiento', resumen: 'Ciudad a elegir, superficie mínima y equipamiento', icono: 'sparkles' },
  { id: 3, titulo: 'Alquileres por canon', resumen: 'Disponibles, del canon más bajo al más alto', icono: 'banknote' },
  { id: 4, titulo: 'Visitas de un inmueble', resumen: 'Línea de tiempo con sus observaciones', icono: 'calendar' },
  { id: 5, titulo: 'Oficina y llaves', resumen: 'Oficina responsable y custodia de llaves', icono: 'key' },
  { id: 6, titulo: 'Dashboard en vivo', resumen: 'Registra un cambio y mira los indicadores', icono: 'layout-grid' },
];

/** Botonera de los casos de demostración. */
@Component({
  selector: 'app-casos-demo',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  template: `
    <section class="cs-casos" aria-labelledby="cs-casos-t">
      <h2 id="cs-casos-t" class="eyebrow">Casos de demostración</h2>
      <div class="cs-casos__lista">
        @for (c of casos; track c.id) {
          <button type="button" class="cs-caso" [attr.aria-pressed]="store.caso() === c.id" (click)="elegir(c.id)">
            <span class="cs-caso__icon"><app-icon [name]="c.icono" /></span>
            <span class="cs-caso__txt">
              <strong><span class="num">{{ c.id }}.</span> {{ c.titulo }}</strong>
              <small>{{ c.resumen }}</small>
            </span>
          </button>
        }
      </div>
    </section>
  `,
  styles: `
    @use 'mixins' as *;
    .cs-casos {
      margin-bottom: var(--s-6);
      h2 {
        margin-bottom: var(--s-3);
      }
    }
    .cs-casos__lista {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: var(--s-3);
      @include hasta-tablet {
        grid-template-columns: repeat(2, minmax(0, 1fr));
      }
      @include mobile {
        display: flex;
        overflow-x: auto;
        scroll-snap-type: x mandatory;
        padding-bottom: var(--s-2);
        margin-inline: calc(-1 * var(--s-4));
        padding-inline: var(--s-4);
        scrollbar-width: none;
      }
    }
    .cs-caso {
      @include glass(var(--r-md));
      display: flex;
      align-items: center;
      gap: var(--s-3);
      padding: var(--s-3) var(--s-4);
      text-align: left;
      color: var(--c-text);
      cursor: pointer;
      transition:
        transform var(--dur) var(--ease),
        box-shadow var(--dur) var(--ease);
      @media (hover: hover) {
        &:hover {
          transform: translateY(-2px);
        }
      }
      &[aria-pressed='true'] {
        background: var(--c-accent-soft);
        border-color: color-mix(in srgb, var(--c-accent) 55%, transparent);
        box-shadow: 0 0 0 3px var(--c-accent-soft);
      }
      @include mobile {
        flex: 0 0 78%;
        scroll-snap-align: start;
      }
    }
    .cs-caso__icon {
      display: grid;
      place-items: center;
      flex: none;
      width: 38px;
      height: 38px;
      border-radius: var(--r-sm);
      background: var(--c-surface);
      color: var(--c-accent-strong);
      app-icon {
        width: 19px;
        height: 19px;
      }
    }
    .cs-caso__txt {
      min-width: 0;
      strong {
        display: block;
        font-size: var(--fs-sm);
        font-weight: 650;
      }
      small {
        display: block;
        font-size: var(--fs-xs);
        color: var(--c-text-2);
      }
    }
  `,
})
export class CasosDemo {
  protected readonly store = inject(ConsultasStore);
  protected readonly casos = CASOS;
  /** Se eligió un caso (la página desplaza el recuadro a la vista). */
  readonly elegido = output<IdCaso>();

  protected elegir(id: IdCaso): void {
    this.store.aplicarCaso(id);
    this.elegido.emit(id);
  }
}

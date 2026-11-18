import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import type { VistaCatalogo } from '../../core/services/preferencias.service';
import { OPCIONES_ORDEN, claveOrden, type Orden } from '../../core/state/catalogo.store';
import { Icon } from '../../shared/ui/icon/icon';

/**
 * Selector de orden + conmutador tarjetas/tabla (Catálogo y Consultas).
 * El host usa `display: contents` para que sus dos piezas se repartan en la barra del padre.
 */
@Component({
  selector: 'app-orden-vista',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  template: `
    <label class="ov-orden">
      <span class="sr-only">Ordenar por</span>
      <app-icon name="sliders" aria-hidden="true" />
      <select [id]="selectId()" class="select" [value]="clave()" (change)="elegir($any($event.target).value)" aria-label="Ordenar por">
        @for (o of opciones; track o.clave) {
          <option [value]="o.clave" [selected]="o.clave === clave()">{{ o.texto }}</option>
        }
      </select>
    </label>

    <div class="ov-vista" role="group" aria-label="Tipo de vista">
      @for (v of vistas; track v.valor) {
        <button type="button" class="ov-vista__btn" [attr.aria-pressed]="vista() === v.valor" (click)="vistaCambiada.emit(v.valor)" [title]="'Vista de ' + v.texto.toLowerCase()">
          <app-icon [name]="v.icono" /><span>{{ v.texto }}</span>
        </button>
      }
    </div>
  `,
  styles: `
    @use 'mixins' as *;
    :host {
      display: contents;
    }
    .ov-orden {
      position: relative;
      flex: 0 1 340px;
      app-icon {
        position: absolute;
        left: 14px;
        top: 50%;
        translate: 0 -50%;
        width: 16px;
        height: 16px;
        color: var(--c-text-3);
        pointer-events: none;
      }
      .select {
        padding-left: 40px;
        border-radius: var(--r-pill);
      }
      @include mobile {
        flex: 1 1 0;
        min-width: 0;
      }
    }
    .ov-vista {
      display: inline-flex;
      margin-left: auto;
      padding: 3px;
      border-radius: var(--r-pill);
      background: var(--c-surface-sunken);
      border: 1px solid var(--c-border);
    }
    .ov-vista__btn {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      min-height: 34px;
      padding: 0 var(--s-4);
      border: 0;
      border-radius: var(--r-pill);
      background: transparent;
      color: var(--c-text-2);
      font-size: var(--fs-sm);
      font-weight: 600;
      transition:
        background-color var(--dur) var(--ease),
        color var(--dur) var(--ease),
        box-shadow var(--dur) var(--ease);
      app-icon {
        width: 16px;
        height: 16px;
      }
      &[aria-pressed='true'] {
        background: var(--c-surface);
        color: var(--c-text);
        box-shadow: var(--shadow-md);
      }
      @include mobile {
        padding: 0 var(--s-3);
        span {
          @include visually-hidden;
        }
      }
    }
  `,
})
export class OrdenVista {
  readonly orden = input.required<Orden>();
  readonly vista = input.required<VistaCatalogo>();
  readonly selectId = input('orden');
  readonly ordenCambiado = output<Orden>();
  readonly vistaCambiada = output<VistaCatalogo>();

  protected readonly opciones = OPCIONES_ORDEN.map((o) => ({ clave: claveOrden(o.orden), texto: o.texto }));
  protected readonly vistas: readonly { valor: VistaCatalogo; texto: string; icono: 'grid' | 'list' }[] = [
    { valor: 'tarjetas', texto: 'Tarjetas', icono: 'grid' },
    { valor: 'tabla', texto: 'Tabla', icono: 'list' },
  ];
  protected readonly clave = computed(() => claveOrden(this.orden()));

  protected elegir(clave: string): void {
    const o = OPCIONES_ORDEN.find((x) => claveOrden(x.orden) === clave);
    if (o) this.ordenCambiado.emit(o.orden);
  }
}

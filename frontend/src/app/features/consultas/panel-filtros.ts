import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import {
  EQUIPAMIENTO_VILLA,
  ESTADOS_INMUEBLE,
  ETIQUETA_EQUIPAMIENTO,
  ETIQUETA_ESTADO,
  ETIQUETA_TIPO,
  TIPOS_INMUEBLE,
  type EstadoInmueble,
  type Modalidad,
  type TipoInmueble,
} from '../../core/models';
import { ConsultasStore } from '../../core/state/consultas.store';
import type { FiltrosConsulta, PrecioDe } from '../../core/utils/consultas';
import { Icon } from '../../shared/ui/icon/icon';

type CampoNumero = 'precioMin' | 'precioMax' | 'supMin' | 'supMax' | 'habMin';

/**
 * Panel de filtros combinables (glass en escritorio; dentro de la hoja inferior en móvil).
 * No guarda estado propio: cada control lee y escribe en ConsultasStore.
 */
@Component({
  selector: 'app-panel-filtros',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  template: `
    @let f = store.filtros();
    <form class="pf" (submit)="$event.preventDefault()" aria-label="Filtros de inmuebles">
      <fieldset class="pf-grupo">
        <legend><app-icon name="map-pin" /> Ubicación</legend>
        <div class="field">
          <label class="field__label" for="cf-ciudad">Ciudad</label>
          <select id="cf-ciudad" class="select" (change)="fijar({ ciudad: valor($event) })">
            <option value="" [selected]="!f.ciudad">Todas</option>
            @for (c of store.ciudades(); track c.valor) {
              <option [value]="c.valor" [selected]="c.valor === f.ciudad">{{ c.valor }} ({{ c.n }})</option>
            }
          </select>
        </div>
        <div class="field">
          <label class="field__label" for="cf-canton">Cantón</label>
          <select id="cf-canton" class="select" (change)="fijar({ canton: valor($event) })" aria-describedby="cf-canton-ayuda">
            <option value="" [selected]="!f.canton">Todos</option>
            @for (c of store.cantones(); track c.valor) {
              <option [value]="c.valor" [selected]="c.valor === f.canton">{{ c.valor }} ({{ c.n }})</option>
            }
          </select>
          <p id="cf-canton-ayuda" class="field__hint">{{ f.ciudad ? 'Sólo cantones de ' + f.ciudad : 'Elige una ciudad para acotar' }}</p>
        </div>
        <div class="field">
          <label class="field__label" for="cf-zona">Zona</label>
          <select id="cf-zona" class="select" (change)="fijar({ zona: valor($event) })" aria-describedby="cf-zona-ayuda">
            <option value="" [selected]="!f.zona">Todas</option>
            @for (z of store.zonas(); track z.valor) {
              <option [value]="z.valor" [selected]="z.valor === f.zona">{{ z.valor }} ({{ z.n }})</option>
            }
          </select>
          <p id="cf-zona-ayuda" class="field__hint">{{ f.ciudad || f.canton ? 'Sólo zonas de ' + (f.canton || f.ciudad) : store.zonas().length + ' zonas en total' }}</p>
        </div>
      </fieldset>

      <fieldset class="pf-grupo">
        <legend><app-icon name="home" /> Inmueble</legend>
        <div class="field">
          <label class="field__label" for="cf-tipo">Tipo</label>
          <select id="cf-tipo" class="select" (change)="fijar({ tipo: $any(valor($event)) })">
            <option value="" [selected]="!f.tipo">Todos</option>
            @for (t of tipos; track t) {
              <option [value]="t" [selected]="t === f.tipo">{{ etiquetaTipo[t] }}</option>
            }
          </select>
        </div>
        <div class="field">
          <label class="field__label" for="cf-modalidad">Modalidad</label>
          <select id="cf-modalidad" class="select" (change)="fijar({ modalidad: $any(valor($event)) })">
            @for (m of modalidades; track m.valor) {
              <option [value]="m.valor" [selected]="m.valor === f.modalidad">{{ m.texto }}</option>
            }
          </select>
        </div>
        <div class="field">
          <label class="field__label" for="cf-estado">Disponibilidad</label>
          <select id="cf-estado" class="select" (change)="fijar({ estado: $any(valor($event)) })">
            <option value="" [selected]="!f.estado">Cualquiera</option>
            @for (e of estados; track e) {
              <option [value]="e" [selected]="e === f.estado">{{ etiquetaEstado[e] }}</option>
            }
          </select>
        </div>
      </fieldset>

      <fieldset class="pf-grupo">
        <legend><app-icon name="banknote" /> Precio (USD)</legend>
        @if (f.modalidad === 'venta' || f.modalidad === 'alquiler') {
          <p class="pf-nota">Se aplica al {{ f.modalidad === 'venta' ? 'precio de venta' : 'canon mensual' }} (lo fija la modalidad).</p>
        } @else {
          <div class="pf-seg" role="radiogroup" aria-label="El rango de precio se aplica a">
            @for (o of preciosDe; track o.valor) {
              <label class="pf-seg__op">
                <input type="radio" name="cf-precio-de" [value]="o.valor" [checked]="f.precioDe === o.valor" (change)="fijar({ precioDe: o.valor })" />
                {{ o.texto }}
              </label>
            }
          </div>
        }
        <div class="pf-rango">
          <div class="field">
            <label class="field__label" for="cf-pmin">{{ store.precioAplicado() === 'venta' ? 'Venta' : 'Canon' }} mínimo</label>
            <input id="cf-pmin" class="input num" type="number" min="0" [step]="paso()" inputmode="numeric" placeholder="Sin mínimo" [value]="f.precioMin ?? ''" (input)="fijarNumero('precioMin', $event)" [attr.aria-invalid]="store.precioInvalido() || null" />
          </div>
          <div class="field">
            <label class="field__label" for="cf-pmax">{{ store.precioAplicado() === 'venta' ? 'Venta' : 'Canon' }} máximo</label>
            <input id="cf-pmax" class="input num" type="number" min="0" [step]="paso()" inputmode="numeric" placeholder="Sin máximo" [value]="f.precioMax ?? ''" (input)="fijarNumero('precioMax', $event)" [attr.aria-invalid]="store.precioInvalido() || null" />
          </div>
        </div>
        @if (store.precioInvalido()) {
          <p class="field__error" role="alert"><app-icon name="alert-circle" /> El mínimo supera al máximo.</p>
        }
      </fieldset>

      <fieldset class="pf-grupo">
        <legend><app-icon name="ruler" /> Superficie (m²)</legend>
        <div class="pf-rango">
          <div class="field">
            <label class="field__label" for="cf-smin">Mínima</label>
            <input id="cf-smin" class="input num" type="number" min="0" step="10" inputmode="numeric" placeholder="Sin mínimo" [value]="f.supMin ?? ''" (input)="fijarNumero('supMin', $event)" [attr.aria-invalid]="store.superficieInvalida() || null" />
          </div>
          <div class="field">
            <label class="field__label" for="cf-smax">Máxima</label>
            <input id="cf-smax" class="input num" type="number" min="0" step="10" inputmode="numeric" placeholder="Sin máximo" [value]="f.supMax ?? ''" (input)="fijarNumero('supMax', $event)" [attr.aria-invalid]="store.superficieInvalida() || null" />
          </div>
        </div>
        @if (store.superficieInvalida()) {
          <p class="field__error" role="alert"><app-icon name="alert-circle" /> La mínima supera a la máxima.</p>
        }
      </fieldset>

      <fieldset class="pf-grupo" [class.pf-grupo--off]="f.tipo !== 'villa'">
        <legend><app-icon name="sparkles" /> Villas</legend>
        @if (f.tipo === 'villa') {
          <div class="field">
            <label class="field__label" for="cf-hab">Habitaciones mínimas</label>
            <select id="cf-hab" class="select" (change)="fijarNumero('habMin', $event)">
              <option value="" [selected]="f.habMin === null">Cualquiera</option>
              @for (n of habitaciones; track n) {
                <option [value]="n" [selected]="n === f.habMin">{{ n }} o más</option>
              }
            </select>
          </div>
          <fieldset class="choice-group">
            <legend>Equipamiento requerido <span class="muted">(todos los marcados)</span></legend>
            <div class="choice-group__items">
              @for (e of equipamiento; track e) {
                <label class="choice">
                  <input type="checkbox" [checked]="f.equipamiento.includes(e)" (change)="store.alternarEquipamiento(e)" />
                  <app-icon name="check" />{{ etiquetaEquipamiento[e] }}
                </label>
              }
            </div>
          </fieldset>
        } @else {
          <p class="pf-nota">Habitaciones mínimas y equipamiento se filtran sólo en villas.</p>
          <button type="button" class="btn btn--sm" (click)="fijar({ tipo: 'villa' })"><app-icon name="sparkles" /> Filtrar villas</button>
        }
      </fieldset>

      <button type="button" class="btn pf-limpiar" (click)="store.limpiar()" [disabled]="!store.hayFiltros()"><app-icon name="x" /> Limpiar filtros</button>
    </form>
  `,
  styles: `
    :host {
      display: block;
    }
    .pf {
      display: flex;
      flex-direction: column;
      gap: var(--s-5);
    }
    .pf-grupo {
      display: flex;
      flex-direction: column;
      gap: var(--s-3);
      min-width: 0;
      margin: 0;
      padding: 0;
      border: 0;
      > legend {
        display: flex;
        align-items: center;
        gap: 6px;
        width: 100%;
        padding: 0 0 var(--s-2);
        margin-bottom: var(--s-1);
        border-bottom: 1px solid var(--c-border);
        font-size: var(--fs-xs);
        font-weight: 700;
        letter-spacing: 0.05em;
        text-transform: uppercase;
        color: var(--c-text-2);
        app-icon {
          width: 14px;
          height: 14px;
        }
      }
      .btn {
        align-self: flex-start;
      }
    }
    .pf-rango {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: var(--s-3);
    }
    .pf-nota {
      font-size: var(--fs-xs);
      color: var(--c-text-2);
    }
    .pf-seg {
      display: inline-flex;
      padding: 3px;
      border-radius: var(--r-pill);
      background: var(--c-surface-sunken);
      border: 1px solid var(--c-border);
    }
    .pf-seg__op {
      position: relative;
      flex: 1;
      padding: 6px var(--s-3);
      border-radius: var(--r-pill);
      font-size: var(--fs-xs);
      font-weight: 600;
      text-align: center;
      color: var(--c-text-2);
      cursor: pointer;
      input {
        position: absolute;
        inset: 0;
        opacity: 0;
        margin: 0;
        cursor: pointer;
      }
      &:has(input:checked) {
        background: var(--c-surface);
        color: var(--c-text);
        box-shadow: var(--shadow-sm);
      }
      &:has(input:focus-visible) {
        outline: 2px solid var(--c-accent);
        outline-offset: 1px;
      }
    }
    .input[aria-invalid='true'] {
      border-color: var(--c-danger);
    }
    .field__error {
      display: flex;
      align-items: center;
      gap: 4px;
      app-icon {
        width: 14px;
        height: 14px;
      }
    }
    .pf-limpiar {
      width: 100%;
    }
  `,
})
export class PanelFiltros {
  protected readonly store = inject(ConsultasStore);

  protected readonly tipos = TIPOS_INMUEBLE;
  protected readonly estados = ESTADOS_INMUEBLE;
  protected readonly equipamiento = EQUIPAMIENTO_VILLA;
  protected readonly etiquetaTipo = ETIQUETA_TIPO;
  protected readonly etiquetaEstado = ETIQUETA_ESTADO;
  protected readonly etiquetaEquipamiento = ETIQUETA_EQUIPAMIENTO;
  protected readonly habitaciones = [1, 2, 3, 4, 5, 6];
  protected readonly modalidades: { valor: Modalidad | ''; texto: string }[] = [
    { valor: '', texto: 'Todas' },
    { valor: 'venta', texto: 'Venta (incluye «ambas»)' },
    { valor: 'alquiler', texto: 'Alquiler (incluye «ambas»)' },
    { valor: 'ambas', texto: 'Sólo venta y alquiler' },
  ];
  protected readonly preciosDe: { valor: PrecioDe; texto: string }[] = [
    { valor: 'venta', texto: 'Precio de venta' },
    { valor: 'alquiler', texto: 'Canon mensual' },
  ];

  protected paso(): number {
    return this.store.precioAplicado() === 'venta' ? 5000 : 50;
  }

  protected valor(e: Event): string {
    return (e.target as HTMLInputElement | HTMLSelectElement).value;
  }

  protected fijar(cambios: Partial<FiltrosConsulta> & { tipo?: TipoInmueble | ''; estado?: EstadoInmueble | '' }): void {
    this.store.fijar(cambios);
  }

  protected fijarNumero(campo: CampoNumero, e: Event): void {
    const crudo = this.valor(e).trim();
    const n = crudo === '' ? null : Number(crudo);
    this.store.fijar({ [campo]: n !== null && Number.isFinite(n) && n >= 0 ? n : null });
  }
}

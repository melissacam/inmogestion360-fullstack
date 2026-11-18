import { CurrencyPipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ETIQUETA_ESTADO, ETIQUETA_MODALIDAD, ETIQUETA_TIPO, TONO_ESTADO, type Inmueble } from '../../core/models';
import type { VistaCatalogo } from '../../core/services/preferencias.service';
import { sinValorDeOrden, type CampoOrden, type Orden } from '../../core/state/catalogo.store';
import { ImgFallback } from '../../shared/directives/img-fallback';
import { ImgAnchoPipe } from '../../shared/pipes/img-ancho.pipe';
import { FavoritoBtn } from '../../shared/ui/favorito-btn/favorito-btn';
import { Icon } from '../../shared/ui/icon/icon';
import { InmuebleCard } from './inmueble-card';

/**
 * Resultados de inmuebles en TARJETAS o TABLA (con cabeceras ordenables).
 * Lo usan el Catálogo y Consultas: recibe la página ya filtrada y ordenada y
 * sólo emite la intención de reordenar (el estado vive en cada store).
 */
@Component({
  selector: 'app-inmuebles-resultados',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, CurrencyPipe, DecimalPipe, InmuebleCard, FavoritoBtn, ImgFallback, ImgAnchoPipe, Icon],
  template: `
    @if (vista() === 'tarjetas') {
      <ul class="ir-grid" [attr.aria-label]="etiqueta()">
        @for (i of inmuebles(); track i._id) {
          <li><app-inmueble-card [inmueble]="i" [aviso]="aviso(i)" /></li>
        }
      </ul>
    } @else {
      <div class="table-card">
        <table class="data-table ir-tabla">
          <caption class="sr-only">{{ etiqueta() }}</caption>
          <thead>
            <tr>
              <th scope="col">Inmueble</th>
              <th scope="col">Ubicación</th>
              <th scope="col" class="num" [attr.aria-sort]="ariaSort('superficie')">
                <button type="button" class="th-sort" (click)="ordenar.emit('superficie')">Superficie<app-icon name="chevron-down" [class.is-asc]="ariaSort('superficie') === 'ascending'" [class.is-on]="ariaSort('superficie') !== 'none'" /></button>
              </th>
              <th scope="col">Modalidad</th>
              <th scope="col" class="num" [attr.aria-sort]="ariaSort('venta')">
                <button type="button" class="th-sort" (click)="ordenar.emit('venta')">Venta<app-icon name="chevron-down" [class.is-asc]="ariaSort('venta') === 'ascending'" [class.is-on]="ariaSort('venta') !== 'none'" /></button>
              </th>
              <th scope="col" class="num" [attr.aria-sort]="ariaSort('alquiler')">
                <button type="button" class="th-sort" (click)="ordenar.emit('alquiler')">Alquiler<app-icon name="chevron-down" [class.is-asc]="ariaSort('alquiler') === 'ascending'" [class.is-on]="ariaSort('alquiler') !== 'none'" /></button>
              </th>
              <th scope="col">Estado</th>
              <th scope="col"><span class="sr-only">Acciones</span></th>
            </tr>
          </thead>
          <tbody>
            @for (i of inmuebles(); track i._id) {
              <tr>
                <td class="cell-full">
                  <div class="cell-main">
                    <img class="thumb" [src]="i.imagenPrincipal | imgAncho: 160" alt="" width="56" height="42" loading="lazy" appImgFallback />
                    <div>
                      <a class="link" [routerLink]="['/catalogo', i._id]"><strong>{{ i.referencia }}</strong></a>
                      <small>{{ etiquetaTipo[i.tipo] }} · {{ i.direccion }}</small>
                    </div>
                  </div>
                </td>
                <td data-label="Ubicación">{{ i.ciudad }}<br /><small class="muted">{{ i.zona }}</small></td>
                <td data-label="Superficie" class="num">{{ i.superficie | number: '1.0-0' }} m²</td>
                <td data-label="Modalidad">{{ etiquetaModalidad[i.modalidad] }}</td>
                <td data-label="Venta" class="num">
                  @if (i.precio.venta) {
                    {{ i.precio.venta | currency: 'USD' : 'symbol' : '1.0-0' }}
                  } @else {
                    <span class="muted" aria-label="Sin precio de venta">—</span>
                  }
                </td>
                <td data-label="Alquiler" class="num">
                  @if (i.precio.alquilerMensual) {
                    {{ i.precio.alquilerMensual | currency: 'USD' : 'symbol' : '1.0-0' }}<small class="muted">/mes</small>
                  } @else {
                    <span class="muted" aria-label="Sin canon de alquiler">—</span>
                  }
                </td>
                <td data-label="Estado"><span class="badge" [class]="'badge--' + tonoEstado[i.estado]">{{ etiquetaEstado[i.estado] }}</span></td>
                <td class="cell-actions">
                  <div class="ir-acciones">
                    <app-favorito-btn [inmuebleId]="i._id" [referencia]="i.referencia" />
                    <a class="icon-btn" [routerLink]="['/catalogo', i._id]" [attr.aria-label]="'Ver detalle de ' + i.referencia" title="Ver detalle"><app-icon name="arrow-right" /></a>
                  </div>
                </td>
              </tr>
            }
          </tbody>
        </table>
      </div>
    }
  `,
  styles: `
    .ir-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(min(100%, 280px), 1fr));
      gap: var(--s-5);
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .th-sort {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding: 0;
      border: 0;
      background: none;
      font: inherit;
      letter-spacing: inherit;
      text-transform: inherit;
      color: inherit;
      cursor: pointer;
      app-icon {
        width: 14px;
        height: 14px;
        opacity: 0.35;
        transition:
          transform var(--dur) var(--ease),
          opacity var(--dur) var(--ease);
        &.is-on {
          opacity: 1;
          color: var(--c-accent-strong);
        }
        &.is-asc {
          transform: rotate(180deg);
        }
      }
      &:hover {
        color: var(--c-text);
      }
    }
    .ir-tabla .cell-main small {
      max-width: 28ch;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .ir-acciones {
      display: flex;
      justify-content: flex-end;
      align-items: center;
      gap: var(--s-1);
    }
  `,
})
export class InmueblesResultados {
  /** Página a mostrar (ya filtrada y ordenada). */
  readonly inmuebles = input.required<readonly Inmueble[]>();
  readonly vista = input.required<VistaCatalogo>();
  readonly orden = input.required<Orden>();
  readonly etiqueta = input('Inmuebles');
  /** Clic en una cabecera ordenable de la tabla. */
  readonly ordenar = output<CampoOrden>();

  protected readonly etiquetaTipo = ETIQUETA_TIPO;
  protected readonly etiquetaEstado = ETIQUETA_ESTADO;
  protected readonly etiquetaModalidad = ETIQUETA_MODALIDAD;
  protected readonly tonoEstado = TONO_ESTADO;

  /** Aviso en la tarjeta de los que no tienen el precio por el que se ordena (van al final). */
  protected aviso(i: Inmueble): string | null {
    const o = this.orden();
    if (!sinValorDeOrden(i, o)) return null;
    return o.campo === 'venta' ? 'Sin precio de venta · solo alquiler' : 'Sin canon de alquiler · solo venta';
  }

  protected ariaSort(campo: CampoOrden): 'ascending' | 'descending' | 'none' {
    const o = this.orden();
    return o.campo !== campo ? 'none' : o.dir === 'asc' ? 'ascending' : 'descending';
  }
}

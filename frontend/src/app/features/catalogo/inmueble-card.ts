import { CurrencyPipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ETIQUETA_ESTADO, ETIQUETA_MODALIDAD, ETIQUETA_TIPO, TONO_ESTADO, type Inmueble } from '../../core/models';
import { resumenCorto } from '../../core/utils/inmueble-vista';
import { ImgFallback } from '../../shared/directives/img-fallback';
import { ImgAnchoPipe } from '../../shared/pipes/img-ancho.pipe';
import { FavoritoBtn } from '../../shared/ui/favorito-btn/favorito-btn';
import { Icon } from '../../shared/ui/icon/icon';

/**
 * Tarjeta del catálogo: imagen principal, referencia, tipo, ubicación, superficie,
 * modalidad, precio(s), badge de disponibilidad y favorito.
 * Toda la tarjeta es clicable (enlace "estirado"), pero el favorito es un botón aparte
 * (no se anidan elementos interactivos).
 */
@Component({
  selector: 'app-inmueble-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, CurrencyPipe, DecimalPipe, ImgFallback, ImgAnchoPipe, FavoritoBtn, Icon],
  template: `
    <article class="ic">
      <div class="ic__media">
        <img [src]="i().imagenPrincipal | imgAncho: 640" [alt]="'Fotografía de ' + i().referencia" width="600" height="400" loading="lazy" decoding="async" appImgFallback />
        <span class="badge ic__estado" [class]="'badge--' + tonoEstado[i().estado]">{{ etiquetaEstado[i().estado] }}</span>
        <app-favorito-btn class="ic__fav" variante="glass" [inmuebleId]="i()._id" [referencia]="i().referencia" />
      </div>

      <div class="ic__body">
        <div class="ic__meta">
          <span class="ic__tipo">{{ etiquetaTipo[i().tipo] }}</span>
          <span class="ic__ref num">{{ i().referencia }}</span>
        </div>
        <h3 class="ic__titulo">
          <a [routerLink]="['/catalogo', i()._id]" class="ic__link">{{ i().direccion }}</a>
        </h3>
        <p class="ic__ubic"><app-icon name="map-pin" />{{ i().zona }}, {{ i().ciudad }}</p>

        <ul class="ic__datos" aria-label="Datos principales">
          <li><app-icon name="ruler" /><span class="num">{{ i().superficie | number: '1.0-0' }} m²</span></li>
          <li><app-icon name="layers" />{{ resumen() }}</li>
        </ul>

        <div class="ic__pie">
          <div class="ic__precios">
            @if (i().precio.venta) {
              <p class="ic__precio num">
                <span class="sr-only">Venta:</span>{{ i().precio.venta | currency: 'USD' : 'symbol' : '1.0-0' }}
              </p>
            }
            @if (i().precio.alquilerMensual) {
              <p class="num" [class.ic__precio]="!i().precio.venta" [class.ic__precio-sec]="!!i().precio.venta">
                <span class="sr-only">Alquiler:</span>{{ i().precio.alquilerMensual | currency: 'USD' : 'symbol' : '1.0-0' }}<small>/mes</small>
              </p>
            }
          </div>
          <span class="chip ic__modalidad" [class.is-active]="i().modalidad === 'ambas'">{{ etiquetaModalidad[i().modalidad] }}</span>
        </div>
        @if (aviso()) {
          <p class="ic__aviso">{{ aviso() }}</p>
        }
      </div>
    </article>
  `,
  styleUrl: './inmueble-card.scss',
})
export class InmuebleCard {
  readonly i = input.required<Inmueble>({ alias: 'inmueble' });
  /** Texto opcional bajo el precio (p. ej. "Sin precio de venta · solo alquiler"). */
  readonly aviso = input<string | null>(null);

  protected readonly etiquetaTipo = ETIQUETA_TIPO;
  protected readonly etiquetaEstado = ETIQUETA_ESTADO;
  protected readonly etiquetaModalidad = ETIQUETA_MODALIDAD;
  protected readonly tonoEstado = TONO_ESTADO;
  protected readonly resumen = computed(() => resumenCorto(this.i()));
}

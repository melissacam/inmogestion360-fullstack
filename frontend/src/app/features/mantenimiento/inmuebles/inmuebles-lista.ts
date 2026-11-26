import { CurrencyPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ETIQUETA_ESTADO, ETIQUETA_MODALIDAD, ETIQUETA_TIPO, TONO_ESTADO, type Inmueble } from '../../../core/models';
import { AuthService } from '../../../core/auth/auth.service';
import { DatosService } from '../../../core/state/datos.service';
import { nombreCompleto } from '../../../core/state/stores';
import { ImgFallback } from '../../../shared/directives/img-fallback';
import { ImgAnchoPipe } from '../../../shared/pipes/img-ancho.pipe';
import { EmptyState } from '../../../shared/ui/empty-state/empty-state';
import { Icon } from '../../../shared/ui/icon/icon';
import { SearchBox } from '../../../shared/ui/search-box/search-box';
import { BajasService } from '../bajas.service';

@Component({
  selector: 'app-inmuebles-lista',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, CurrencyPipe, SearchBox, EmptyState, Icon, ImgFallback, ImgAnchoPipe],
  template: `
    <div class="toolbar">
      <app-search-box [(valor)]="q" inputId="buscar-inmuebles" etiqueta="Buscar inmuebles" placeholder="Referencia, dirección, ciudad, zona…" />
      <span class="toolbar__count num" aria-live="polite">{{ filas().length }} de {{ datos.inmuebles.total() }}</span>
      <span class="toolbar__spacer"></span>
      <a class="btn btn--primary" routerLink="nuevo" [class.is-disabled]="datos.soloLectura()" [attr.aria-disabled]="datos.soloLectura()" (click)="bloquearSiSoloLectura($event)">
        <app-icon name="plus" /> Nuevo inmueble
      </a>
    </div>

    @if (!datos.inmuebles.cargado()) {
      <div class="table-card" aria-busy="true">
        @for (n of [1, 2, 3, 4]; track n) {
          <div class="skeleton" style="height: 56px; margin: 12px"></div>
        }
      </div>
    } @else if (!filas().length) {
      <div class="table-card">
        @if (datos.inmuebles.total()) {
          <app-empty-state titulo="Sin resultados" [mensaje]="'Ningún inmueble coincide con «' + q() + '».'">
            <button type="button" class="btn" (click)="q.set('')">Limpiar búsqueda</button>
          </app-empty-state>
        } @else {
          <app-empty-state icono="home" titulo="Aún no hay inmuebles" mensaje="Registra el primero para que aparezca en el catálogo y el dashboard.">
            <a class="btn btn--primary" routerLink="nuevo"><app-icon name="plus" /> Nuevo inmueble</a>
          </app-empty-state>
        }
      </div>
    } @else {
      <div class="table-card">
        <table class="data-table">
          <caption class="sr-only">Inmuebles registrados</caption>
          <thead>
            <tr>
              <th scope="col">Inmueble</th>
              <th scope="col">Ubicación</th>
              <th scope="col">Modalidad</th>
              <th scope="col" class="num">Precio</th>
              <th scope="col">Estado</th>
              <th scope="col">Propietario</th>
              <th scope="col"><span class="sr-only">Acciones</span></th>
            </tr>
          </thead>
          <tbody>
            @for (f of filas(); track f.i._id) {
              <tr>
                <td class="cell-full">
                  <div class="cell-main">
                    <img class="thumb" [src]="f.i.imagenPrincipal | imgAncho: 160" alt="" loading="lazy" appImgFallback />
                    <div>
                      <strong>{{ f.i.referencia }}</strong>
                      <small>{{ etiquetaTipo[f.i.tipo] }} · {{ f.i.superficie }} m²</small>
                    </div>
                  </div>
                </td>
                <td data-label="Ubicación">{{ f.i.ciudad }}<br /><small class="muted">{{ f.i.zona }}</small></td>
                <td data-label="Modalidad">{{ etiquetaModalidad[f.i.modalidad] }}</td>
                <td data-label="Precio" class="num">
                  @if (f.i.precio.venta) {
                    <div>{{ f.i.precio.venta | currency: 'USD' : 'symbol' : '1.0-0' }}</div>
                  }
                  @if (f.i.precio.alquilerMensual) {
                    <div class="muted">{{ f.i.precio.alquilerMensual | currency: 'USD' : 'symbol' : '1.0-0' }}/mes</div>
                  }
                </td>
                <td data-label="Estado"><span class="badge" [class]="'badge--' + tonoEstado[f.i.estado]">{{ etiquetaEstado[f.i.estado] }}</span></td>
                <td data-label="Propietario">{{ f.propietario }}</td>
                <td class="cell-actions">
                  <a class="icon-btn" [routerLink]="['/catalogo', f.i._id]" [attr.aria-label]="'Ver ' + f.i.referencia + ' en el catálogo'" title="Ver en el catálogo"><app-icon name="eye" /></a>
                  <a class="icon-btn" [routerLink]="[f.i._id, 'editar']" [attr.aria-label]="'Editar ' + f.i.referencia" title="Editar" [class.is-disabled]="datos.soloLectura()" (click)="bloquearSiSoloLectura($event)"><app-icon name="pencil" /></a>
                  <!-- Bajas: sólo administradores (el servidor responde 403 al agente) -->
                  @if (auth.esAdmin()) {
                    <button type="button" class="icon-btn icon-btn--danger" (click)="eliminar(f.i)" [disabled]="datos.soloLectura()" [attr.aria-label]="'Eliminar ' + f.i.referencia" title="Eliminar"><app-icon name="trash" /></button>
                  }
                </td>
              </tr>
            }
          </tbody>
        </table>
      </div>
    }
  `,
})
export class InmueblesLista {
  protected readonly datos = inject(DatosService);
  protected readonly auth = inject(AuthService);
  private readonly bajas = inject(BajasService);

  protected readonly etiquetaTipo = ETIQUETA_TIPO;
  protected readonly etiquetaEstado = ETIQUETA_ESTADO;
  protected readonly etiquetaModalidad = ETIQUETA_MODALIDAD;
  protected readonly tonoEstado = TONO_ESTADO;

  protected readonly q = signal('');

  /** La búsqueda la resuelve el store (sobre una copia); aquí sólo se enlazan nombres para mostrar. */
  protected readonly filas = computed(() =>
    this.datos.inmuebles.filtrarPorTexto(this.q()).map((i) => {
      const p = this.datos.propietarios.buscar(i.propietarioId);
      return { i, propietario: p ? nombreCompleto(p) : '—' };
    }),
  );

  protected eliminar(i: Inmueble): void {
    void this.bajas.eliminarInmueble(i);
  }

  protected bloquearSiSoloLectura(evento: Event): void {
    if (this.datos.soloLectura()) evento.preventDefault();
  }
}

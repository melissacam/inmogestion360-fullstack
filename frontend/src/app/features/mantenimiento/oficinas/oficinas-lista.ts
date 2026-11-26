import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../../core/auth/auth.service';
import type { Oficina } from '../../../core/models';
import { DatosService } from '../../../core/state/datos.service';
import { EmptyState } from '../../../shared/ui/empty-state/empty-state';
import { Icon } from '../../../shared/ui/icon/icon';
import { SearchBox } from '../../../shared/ui/search-box/search-box';
import { BajasService } from '../bajas.service';

@Component({
  selector: 'app-oficinas-lista',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, SearchBox, EmptyState, Icon],
  template: `
    <div class="toolbar">
      <app-search-box [(valor)]="q" inputId="buscar-oficinas" etiqueta="Buscar oficinas" placeholder="Código, nombre, ciudad, responsable…" />
      <span class="toolbar__count num" aria-live="polite">{{ filas().length }} de {{ datos.oficinas.total() }}</span>
      <span class="toolbar__spacer"></span>
      @if (auth.esAdmin()) {
        <a class="btn btn--primary" routerLink="nuevo" [class.is-disabled]="datos.soloLectura()"><app-icon name="plus" /> Nueva oficina</a>
      }
    </div>

    @if (!datos.oficinas.cargado()) {
      <div class="table-card" aria-busy="true">
        @for (n of [1, 2, 3]; track n) {
          <div class="skeleton" style="height: 52px; margin: 12px"></div>
        }
      </div>
    } @else if (!filas().length) {
      <div class="table-card">
        @if (datos.oficinas.total()) {
          <app-empty-state titulo="Sin resultados" [mensaje]="'Ninguna oficina coincide con «' + q() + '».'">
            <button type="button" class="btn" (click)="q.set('')">Limpiar búsqueda</button>
          </app-empty-state>
        } @else {
          <app-empty-state icono="briefcase" titulo="Aún no hay oficinas" mensaje="Registra una oficina para poder asignarle inmuebles y custodia de llaves.">
            <a class="btn btn--primary" routerLink="nuevo"><app-icon name="plus" /> Nueva oficina</a>
          </app-empty-state>
        }
      </div>
    } @else {
      <div class="table-card">
        <table class="data-table">
          <caption class="sr-only">Oficinas de la agencia</caption>
          <thead>
            <tr>
              <th scope="col">Oficina</th>
              <th scope="col">Ubicación</th>
              <th scope="col">Responsable</th>
              <th scope="col">Contacto</th>
              <th scope="col" class="num">Responsable de</th>
              <th scope="col" class="num">Llaves</th>
              <th scope="col"><span class="sr-only">Acciones</span></th>
            </tr>
          </thead>
          <tbody>
            @for (f of filas(); track f.o._id) {
              <tr>
                <td class="cell-full">
                  <div class="cell-main">
                    <span class="avatar" aria-hidden="true"><app-icon name="briefcase" /></span>
                    <div>
                      <strong>{{ f.o.codigo }}</strong>
                      <small>{{ f.o.nombre }}</small>
                    </div>
                  </div>
                </td>
                <td data-label="Ubicación">{{ f.o.ciudad }}<br /><small class="muted">Cantón {{ f.o.canton }}</small></td>
                <td data-label="Responsable">{{ f.o.responsable }}</td>
                <td data-label="Contacto">
                  <span class="num">{{ f.o.telefono }}</span><br /><small class="muted">{{ f.o.email }}</small>
                </td>
                <td data-label="Responsable de" class="num"><span class="badge badge--plain" [class.badge--accent]="f.responsable > 0">{{ f.responsable }}</span></td>
                <td data-label="Llaves" class="num"><span class="badge badge--plain" [class.badge--accent]="f.llaves > 0">{{ f.llaves }}</span></td>
                <td class="cell-actions">
                  @if (auth.esAdmin()) {
                  <a class="icon-btn" [routerLink]="[f.o._id, 'editar']" [attr.aria-label]="'Editar la oficina ' + f.o.codigo" title="Editar" [class.is-disabled]="datos.soloLectura()"><app-icon name="pencil" /></a>
                  <button type="button" class="icon-btn icon-btn--danger" (click)="eliminar(f.o)" [disabled]="datos.soloLectura()" [attr.aria-label]="'Eliminar la oficina ' + f.o.codigo" title="Eliminar"><app-icon name="trash" /></button>
                  }
                </td>
              </tr>
            }
          </tbody>
        </table>
      </div>
    }
  `,
  styles: `
    .avatar app-icon {
      width: 18px;
      height: 18px;
    }
  `,
})
export class OficinasLista {
  protected readonly datos = inject(DatosService);
  protected readonly auth = inject(AuthService);
  private readonly bajas = inject(BajasService);
  protected readonly q = signal('');

  /** Cuántos inmuebles tiene a cargo cada oficina (responsable) y cuántas llaves custodia. */
  private readonly relaciones = computed(() => {
    const resp = new Map<string, number>();
    const llaves = new Map<string, number>();
    for (const i of this.datos.inmuebles.items()) {
      resp.set(i.oficinaResponsableId, (resp.get(i.oficinaResponsableId) ?? 0) + 1);
      const custodia = i.oficinaLlavesId ?? i.oficinaResponsableId;
      llaves.set(custodia, (llaves.get(custodia) ?? 0) + 1);
    }
    return { resp, llaves };
  });

  protected readonly filas = computed(() => {
    const { resp, llaves } = this.relaciones();
    return this.datos.oficinas.filtrarPorTexto(this.q()).map((o) => ({ o, responsable: resp.get(o._id) ?? 0, llaves: llaves.get(o._id) ?? 0 }));
  });

  protected eliminar(o: Oficina): void {
    void this.bajas.eliminarOficina(o);
  }
}

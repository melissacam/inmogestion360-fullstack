import { CurrencyPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ETIQUETA_MODALIDAD, ETIQUETA_TIPO, type Cliente } from '../../../core/models';
import { DatosService } from '../../../core/state/datos.service';
import { EmptyState } from '../../../shared/ui/empty-state/empty-state';
import { Icon } from '../../../shared/ui/icon/icon';
import { SearchBox } from '../../../shared/ui/search-box/search-box';
import { BajasService } from '../bajas.service';
import { iniciales } from '../mantenimiento-utils';

@Component({
  selector: 'app-clientes-lista',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, CurrencyPipe, SearchBox, EmptyState, Icon],
  template: `
    <div class="toolbar">
      <app-search-box [(valor)]="q" inputId="buscar-clientes" etiqueta="Buscar clientes" placeholder="Nombre, cédula, correo, teléfono…" />
      <span class="toolbar__count num" aria-live="polite">{{ filas().length }} de {{ datos.clientes.total() }}</span>
      <span class="toolbar__spacer"></span>
      <a class="btn btn--primary" routerLink="nuevo" [class.is-disabled]="datos.soloLectura()"><app-icon name="plus" /> Nuevo cliente</a>
    </div>

    @if (!datos.clientes.cargado()) {
      <div class="table-card" aria-busy="true">
        @for (n of [1, 2, 3]; track n) {
          <div class="skeleton" style="height: 52px; margin: 12px"></div>
        }
      </div>
    } @else if (!filas().length) {
      <div class="table-card">
        @if (datos.clientes.total()) {
          <app-empty-state titulo="Sin resultados" [mensaje]="'Ningún cliente coincide con «' + q() + '».'">
            <button type="button" class="btn" (click)="q.set('')">Limpiar búsqueda</button>
          </app-empty-state>
        } @else {
          <app-empty-state icono="users" titulo="Aún no hay clientes" mensaje="Registra clientes para programarles visitas.">
            <a class="btn btn--primary" routerLink="nuevo"><app-icon name="plus" /> Nuevo cliente</a>
          </app-empty-state>
        }
      </div>
    } @else {
      <div class="table-card">
        <table class="data-table">
          <caption class="sr-only">Clientes registrados</caption>
          <thead>
            <tr>
              <th scope="col">Cliente</th>
              <th scope="col">Teléfono</th>
              <th scope="col">Correo</th>
              <th scope="col">Preferencias</th>
              <th scope="col" class="num">Visitas</th>
              <th scope="col"><span class="sr-only">Acciones</span></th>
            </tr>
          </thead>
          <tbody>
            @for (f of filas(); track f.c._id) {
              <tr>
                <td class="cell-full">
                  <div class="cell-main">
                    <span class="avatar" aria-hidden="true">{{ f.iniciales }}</span>
                    <div>
                      <strong>{{ f.c.nombres }} {{ f.c.apellidos }}</strong>
                      <small class="num">C.I. {{ f.c.cedula }}</small>
                    </div>
                  </div>
                </td>
                <td data-label="Teléfono" class="num">{{ f.c.telefono }}</td>
                <td data-label="Correo">{{ f.c.email }}</td>
                <td data-label="Preferencias" class="cell-full">
                  @if (f.c.preferencias; as pr) {
                    <span class="muted">
                      {{ pr.tipos.length ? tiposTexto(pr.tipos) : 'Cualquier tipo' }}
                      @if (pr.modalidad) {
                        · {{ etiquetaModalidad[pr.modalidad] }}
                      }
                      @if (pr.presupuestoMax) {
                        · hasta {{ pr.presupuestoMax | currency: 'USD' : 'symbol' : '1.0-0' }}
                      }
                    </span>
                  } @else {
                    <span class="muted">—</span>
                  }
                </td>
                <td data-label="Visitas" class="num"><span class="badge badge--plain" [class.badge--info]="f.visitas > 0">{{ f.visitas }}</span></td>
                <td class="cell-actions">
                  <a class="icon-btn" routerLink="/visitas/historial/cliente" [queryParams]="{ id: f.c._id }" [attr.aria-label]="'Historial de visitas de ' + f.c.nombres + ' ' + f.c.apellidos" title="Historial de visitas"><app-icon name="history" /></a>
                  <a class="icon-btn" [routerLink]="[f.c._id, 'editar']" [attr.aria-label]="'Editar a ' + f.c.nombres + ' ' + f.c.apellidos" title="Editar" [class.is-disabled]="datos.soloLectura()"><app-icon name="pencil" /></a>
                  <button type="button" class="icon-btn icon-btn--danger" (click)="eliminar(f.c)" [disabled]="datos.soloLectura()" [attr.aria-label]="'Eliminar a ' + f.c.nombres + ' ' + f.c.apellidos" title="Eliminar"><app-icon name="trash" /></button>
                </td>
              </tr>
            }
          </tbody>
        </table>
      </div>
    }
  `,
})
export class ClientesLista {
  protected readonly datos = inject(DatosService);
  private readonly bajas = inject(BajasService);
  protected readonly etiquetaModalidad = ETIQUETA_MODALIDAD;
  protected readonly q = signal('');

  protected readonly filas = computed(() => {
    const conteo = this.datos.visitas.conteoPorCliente();
    return this.datos.clientes.filtrarPorTexto(this.q()).map((c) => ({ c, iniciales: iniciales(c), visitas: conteo.get(c._id) ?? 0 }));
  });

  protected tiposTexto(tipos: readonly (keyof typeof ETIQUETA_TIPO)[]): string {
    return tipos.map((t) => ETIQUETA_TIPO[t]).join(', ');
  }

  protected eliminar(c: Cliente): void {
    void this.bajas.eliminarCliente(c);
  }
}

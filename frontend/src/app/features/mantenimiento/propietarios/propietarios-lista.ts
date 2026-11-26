import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { Propietario } from '../../../core/models';
import { AuthService } from '../../../core/auth/auth.service';
import { DatosService } from '../../../core/state/datos.service';
import { EmptyState } from '../../../shared/ui/empty-state/empty-state';
import { Icon } from '../../../shared/ui/icon/icon';
import { SearchBox } from '../../../shared/ui/search-box/search-box';
import { BajasService } from '../bajas.service';
import { iniciales } from '../mantenimiento-utils';

@Component({
  selector: 'app-propietarios-lista',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, SearchBox, EmptyState, Icon],
  template: `
    <div class="toolbar">
      <app-search-box [(valor)]="q" inputId="buscar-propietarios" etiqueta="Buscar propietarios" placeholder="Nombre, cédula, correo, teléfono…" />
      <span class="toolbar__count num" aria-live="polite">{{ filas().length }} de {{ datos.propietarios.total() }}</span>
      <span class="toolbar__spacer"></span>
      <a class="btn btn--primary" routerLink="nuevo" [class.is-disabled]="datos.soloLectura()"><app-icon name="plus" /> Nuevo propietario</a>
    </div>

    @if (!datos.propietarios.cargado()) {
      <div class="table-card" aria-busy="true">
        @for (n of [1, 2, 3]; track n) {
          <div class="skeleton" style="height: 52px; margin: 12px"></div>
        }
      </div>
    } @else if (!filas().length) {
      <div class="table-card">
        @if (datos.propietarios.total()) {
          <app-empty-state titulo="Sin resultados" [mensaje]="'Ningún propietario coincide con «' + q() + '».'">
            <button type="button" class="btn" (click)="q.set('')">Limpiar búsqueda</button>
          </app-empty-state>
        } @else {
          <app-empty-state icono="user" titulo="Aún no hay propietarios" mensaje="Registra un propietario para poder asignarle inmuebles.">
            <a class="btn btn--primary" routerLink="nuevo"><app-icon name="plus" /> Nuevo propietario</a>
          </app-empty-state>
        }
      </div>
    } @else {
      <div class="table-card">
        <table class="data-table">
          <caption class="sr-only">Propietarios registrados</caption>
          <thead>
            <tr>
              <th scope="col">Propietario</th>
              <th scope="col">Teléfono</th>
              <th scope="col">Correo</th>
              <th scope="col">Dirección</th>
              <th scope="col" class="num">Inmuebles</th>
              <th scope="col"><span class="sr-only">Acciones</span></th>
            </tr>
          </thead>
          <tbody>
            @for (f of filas(); track f.p._id) {
              <tr>
                <td class="cell-full">
                  <div class="cell-main">
                    <span class="avatar" aria-hidden="true">{{ f.iniciales }}</span>
                    <div>
                      <strong>{{ f.p.nombres }} {{ f.p.apellidos }}</strong>
                      <small class="num">C.I. {{ f.p.cedula }}</small>
                    </div>
                  </div>
                </td>
                <td data-label="Teléfono" class="num">{{ f.p.telefono }}</td>
                <td data-label="Correo">{{ f.p.email }}</td>
                <td data-label="Dirección">{{ f.p.direccion }}</td>
                <td data-label="Inmuebles" class="num">
                  <span class="badge badge--plain" [class.badge--accent]="f.inmuebles > 0">{{ f.inmuebles }}</span>
                </td>
                <td class="cell-actions">
                  <a class="icon-btn" [routerLink]="[f.p._id, 'editar']" [attr.aria-label]="'Editar a ' + f.p.nombres + ' ' + f.p.apellidos" title="Editar" [class.is-disabled]="datos.soloLectura()"><app-icon name="pencil" /></a>
                  <!-- Bajas: sólo administradores (el servidor responde 403 al agente) -->
                  @if (auth.esAdmin()) {
                    <button type="button" class="icon-btn icon-btn--danger" (click)="eliminar(f.p)" [disabled]="datos.soloLectura()" [attr.aria-label]="'Eliminar a ' + f.p.nombres + ' ' + f.p.apellidos" title="Eliminar"><app-icon name="trash" /></button>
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
export class PropietariosLista {
  protected readonly datos = inject(DatosService);
  protected readonly auth = inject(AuthService);
  private readonly bajas = inject(BajasService);
  protected readonly q = signal('');

  protected readonly filas = computed(() => {
    const conteo = this.datos.inmuebles.conteoPorPropietario();
    return this.datos.propietarios.filtrarPorTexto(this.q()).map((p) => ({ p, iniciales: iniciales(p), inmuebles: conteo.get(p._id) ?? 0 }));
  });

  protected eliminar(p: Propietario): void {
    void this.bajas.eliminarPropietario(p);
  }
}

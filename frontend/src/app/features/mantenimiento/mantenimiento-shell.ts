import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { DatosService } from '../../core/state/datos.service';
import { Icon, type NombreIcono } from '../../shared/ui/icon/icon';
import { PageHeader } from '../../shared/ui/page-header/page-header';
import { ReasignarDialog } from './reasignar-dialog';

/** Contenedor de Mantenimiento: control segmentado para las 4 entidades + outlet hijo + diálogo de reasignación. */
@Component({
  selector: 'app-mantenimiento-shell',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterOutlet, RouterLink, RouterLinkActive, PageHeader, Icon, ReasignarDialog],
  template: `
    <div class="page">
      <app-page-header eyebrow="Administración" titulo="Mantenimiento" subtitulo="Altas, ediciones y bajas de inmuebles, propietarios, oficinas y clientes." />
      <nav class="segmented glass" aria-label="Entidades">
        @for (s of secciones(); track s.ruta) {
          <a class="segmented__item" [routerLink]="s.ruta" routerLinkActive="is-active" ariaCurrentWhenActive="page">
            <app-icon [name]="s.icono" />
            <span>{{ s.etiqueta }}</span>
            <span class="segmented__count num">{{ s.total }}</span>
          </a>
        }
      </nav>
      <router-outlet />
      <!-- Flujo de la regla 6: aparece ante un 409 al borrar propietario u oficina -->
      <app-reasignar-dialog />
    </div>
  `,
})
export class MantenimientoShell {
  private readonly datos = inject(DatosService);
  protected readonly secciones = computed<{ ruta: string; etiqueta: string; icono: NombreIcono; total: number }[]>(() => [
    { ruta: 'inmuebles', etiqueta: 'Inmuebles', icono: 'home', total: this.datos.inmuebles.total() },
    { ruta: 'propietarios', etiqueta: 'Propietarios', icono: 'user', total: this.datos.propietarios.total() },
    { ruta: 'oficinas', etiqueta: 'Oficinas', icono: 'briefcase', total: this.datos.oficinas.total() },
    { ruta: 'clientes', etiqueta: 'Clientes', icono: 'users', total: this.datos.clientes.total() },
  ]);
}

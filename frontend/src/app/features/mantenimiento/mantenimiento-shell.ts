import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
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
      <app-page-header eyebrow="Administración" titulo="Mantenimiento" [subtitulo]="auth.esAdmin() ? 'Altas, ediciones y bajas de inmuebles, propietarios, oficinas, clientes y usuarios.' : 'Altas y ediciones de inmuebles, propietarios y clientes; consulta de oficinas.'" />
      <nav class="segmented glass" aria-label="Entidades">
        @for (s of secciones(); track s.ruta) {
          <a class="segmented__item" [routerLink]="s.ruta" routerLinkActive="is-active" ariaCurrentWhenActive="page">
            <app-icon [name]="s.icono" />
            <span>{{ s.etiqueta }}</span>
            @if (s.total !== null) {
              <span class="segmented__count num">{{ s.total }}</span>
            }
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
  protected readonly auth = inject(AuthService);
  protected readonly secciones = computed<{ ruta: string; etiqueta: string; icono: NombreIcono; total: number | null }[]>(() => [
    { ruta: 'inmuebles', etiqueta: 'Inmuebles', icono: 'home', total: this.datos.inmuebles.total() },
    { ruta: 'propietarios', etiqueta: 'Propietarios', icono: 'user', total: this.datos.propietarios.total() },
    { ruta: 'oficinas', etiqueta: 'Oficinas', icono: 'briefcase', total: this.datos.oficinas.total() },
    { ruta: 'clientes', etiqueta: 'Clientes', icono: 'users', total: this.datos.clientes.total() },
    // Gestión de usuarios: sólo administradores (menú según rol)
    ...(this.auth.esAdmin() ? [{ ruta: 'usuarios', etiqueta: 'Usuarios', icono: 'shield' as NombreIcono, total: null }] : []),
  ]);
}

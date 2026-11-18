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
  styles: `
    .segmented {
      display: inline-flex;
      gap: 4px;
      padding: 5px;
      margin-bottom: var(--s-6);
      border-radius: var(--r-pill);
      max-width: 100%;
      overflow-x: auto;
      scrollbar-width: none;
    }
    .segmented__item {
      display: inline-flex;
      align-items: center;
      gap: 7px;
      height: 38px;
      padding: 0 14px;
      border-radius: var(--r-pill);
      color: var(--c-text-2);
      font-size: var(--fs-sm);
      font-weight: 560;
      white-space: nowrap;
      transition: background-color var(--dur) var(--ease), color var(--dur) var(--ease);
    }
    .segmented__item app-icon {
      width: 16px;
      height: 16px;
    }
    .segmented__item.is-active {
      background: var(--c-indicator);
      color: var(--c-text);
      box-shadow: var(--shadow-sm), 0 4px 12px rgba(30, 40, 60, 0.08);
    }
    .segmented__count {
      min-width: 22px;
      padding: 0 6px;
      border-radius: var(--r-pill);
      background: var(--c-accent-soft);
      color: var(--c-accent-strong);
      font-size: var(--fs-xs);
      text-align: center;
    }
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

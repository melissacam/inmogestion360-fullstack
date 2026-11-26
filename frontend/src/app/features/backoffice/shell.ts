import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatListModule } from '@angular/material/list';
import { MatSidenavModule } from '@angular/material/sidenav';
import { MatToolbarModule } from '@angular/material/toolbar';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { ETIQUETA_ROL, type Rol } from '../../core/auth/sesion';
import { ViewportService } from '../../core/services/viewport.service';
import { Icon, type NombreIcono } from '../../shared/ui/icon/icon';

interface Enlace {
  ruta: string;
  texto: string;
  icono: NombreIcono;
  roles?: Rol[];
}

const BACK_OFFICE: Enlace[] = [
  { ruta: '/admin/dashboard', texto: 'Dashboard', icono: 'layout-grid' },
  { ruta: '/admin/contratos', texto: 'Contratos', icono: 'file-text' },
  { ruta: '/admin/arrendatarios', texto: 'Arrendatarios', icono: 'users' },
  { ruta: '/admin/pagos', texto: 'Pagos', icono: 'banknote' },
  { ruta: '/admin/garantias', texto: 'Garantías', icono: 'shield' },
  { ruta: '/admin/imagenes', texto: 'Imágenes', icono: 'image' },
  { ruta: '/admin/consultas', texto: 'Consultas', icono: 'search' },
  { ruta: '/admin/reportes', texto: 'Reportes Excel', icono: 'download' },
  { ruta: '/admin/usuarios', texto: 'Usuarios', icono: 'key', roles: ['admin'] },
];

/** Pantallas de la Fase 1 (se conservan tal cual; sólo se enlazan). */
const FASE_1: Enlace[] = [
  { ruta: '/catalogo', texto: 'Catálogo', icono: 'home' },
  { ruta: '/mantenimiento', texto: 'Mantenimiento', icono: 'sliders' },
  { ruta: '/visitas', texto: 'Visitas', icono: 'calendar' },
  { ruta: '/dashboard', texto: 'Dashboard Fase 1', icono: 'grid' },
  { ruta: '/reportes', texto: 'Reportes Fase 1', icono: 'printer' },
];

@Component({
  selector: 'bo-shell',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatSidenavModule, MatToolbarModule, MatListModule, MatButtonModule, RouterOutlet, RouterLink, RouterLinkActive, Icon],
  template: `
    <mat-sidenav-container class="bo">
      <mat-sidenav #nav [mode]="movil() ? 'over' : 'side'" [opened]="!movil()" class="bo__nav">
        <div class="bo__marca">Back Office</div>
        <mat-nav-list>
          @for (e of enlaces(); track e.ruta) {
            <a mat-list-item [routerLink]="e.ruta" routerLinkActive="activo" #rla="routerLinkActive" [activated]="rla.isActive" (click)="movil() && nav.close()">
              <app-icon matListItemIcon [name]="e.icono" /> <span matListItemTitle>{{ e.texto }}</span>
            </a>
          }
          <div mat-subheader>Pantallas de la Fase 1</div>
          @for (e of fase1; track e.ruta) {
            <a mat-list-item [routerLink]="e.ruta"><app-icon matListItemIcon [name]="e.icono" /> <span matListItemTitle>{{ e.texto }}</span></a>
          }
        </mat-nav-list>
      </mat-sidenav>
      <mat-sidenav-content>
        <mat-toolbar class="bo__barra">
          <button mat-icon-button (click)="nav.toggle()" aria-label="Mostrar u ocultar menú"><app-icon name="list" /></button>
          <span class="bo__titulo">InmoGestión 360</span>
          <span class="bo__espacio"></span>
          @if (auth.usuario(); as u) {
            <span class="bo__usuario">{{ u.nombres }} · {{ etiqueta[u.rol] }}</span>
          }
          <button mat-stroked-button (click)="auth.cerrarSesion()"><app-icon name="log-out" /> Cerrar sesión</button>
        </mat-toolbar>
        <div class="bo__contenido"><router-outlet /></div>
      </mat-sidenav-content>
    </mat-sidenav-container>
  `,
})
export class BackOfficeShell {
  readonly auth = inject(AuthService);
  private readonly viewport = inject(ViewportService);
  readonly etiqueta = ETIQUETA_ROL;
  readonly fase1 = FASE_1;
  readonly movil = computed(() => this.viewport.movil());
  readonly enlaces = computed(() => BACK_OFFICE.filter((e) => !e.roles || this.auth.tieneRol(e.roles)));
}

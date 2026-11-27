import { Injectable } from '@angular/core';
import { DateAdapter, MAT_DATE_FORMATS, MAT_DATE_LOCALE, NativeDateAdapter, type MatDateFormats } from '@angular/material/core';
import { Dialog } from '@angular/cdk/dialog';
import { MatDialog } from '@angular/material/dialog';
import { MatPaginatorIntl } from '@angular/material/paginator';
import type { Routes } from '@angular/router';
import { rolGuard } from '../../core/auth/guards';

/** Textos del paginador en español. */
@Injectable()
export class PaginadorEs extends MatPaginatorIntl {
  override itemsPerPageLabel = 'Filas por página';
  override nextPageLabel = 'Página siguiente';
  override previousPageLabel = 'Página anterior';
  override firstPageLabel = 'Primera página';
  override lastPageLabel = 'Última página';
  override getRangeLabel = (page: number, size: number, total: number) =>
    total === 0 ? '0 de 0' : `${page * size + 1} – ${Math.min((page + 1) * size, total)} de ${total}`;
}

/** Adaptador nativo que además entiende fechas escritas a mano como dd/mm/aaaa. */
@Injectable()
export class AdaptadorFechaEc extends NativeDateAdapter {
  override parse(valor: unknown): Date | null {
    if (typeof valor === 'string') {
      const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(valor.trim());
      if (m) {
        const d = new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]));
        return d.getDate() === Number(m[1]) ? d : this.invalid();
      }
    }
    return super.parse(valor);
  }

  override format(fecha: Date, formato: object): string {
    if ((formato as { tipo?: string }).tipo === 'entrada') {
      return `${String(fecha.getDate()).padStart(2, '0')}/${String(fecha.getMonth() + 1).padStart(2, '0')}/${fecha.getFullYear()}`;
    }
    return super.format(fecha, formato);
  }
}

export const FORMATOS_FECHA: MatDateFormats = {
  parse: { dateInput: { tipo: 'entrada' } },
  display: {
    dateInput: { tipo: 'entrada' },
    monthYearLabel: { year: 'numeric', month: 'short' },
    dateA11yLabel: { year: 'numeric', month: 'long', day: 'numeric' },
    monthYearA11yLabel: { year: 'numeric', month: 'long' },
  },
};

/**
 * Proveedores de Material del Back Office. MatDialog (y el Dialog del CDK en que se apoya) se registran AQUÍ (y no sólo en root) para que los
 * diálogos se creen con el inyector de esta ruta y vean el DateAdapter; así Material no entra en el bundle inicial.
 */
const PROVEEDORES_MATERIAL = [
  Dialog,
  MatDialog,
  { provide: DateAdapter, useClass: AdaptadorFechaEc },
  { provide: MAT_DATE_LOCALE, useValue: 'es-EC' },
  { provide: MAT_DATE_FORMATS, useValue: FORMATOS_FECHA },
  { provide: MatPaginatorIntl, useClass: PaginadorEs },
];

/** Back Office (Angular Material): sólo personal; usuarios sólo admin. */
export const BACKOFFICE_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () => import('./shell').then((m) => m.BackOfficeShell),
    providers: PROVEEDORES_MATERIAL,
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
      { path: 'dashboard', title: 'Dashboard administrativo', loadComponent: () => import('./dashboard-admin').then((m) => m.DashboardAdmin) },
      { path: 'contratos', title: 'Contratos', loadComponent: () => import('./contratos').then((m) => m.ContratosPage) },
      { path: 'arrendatarios', title: 'Arrendatarios', loadComponent: () => import('./arrendatarios').then((m) => m.ArrendatariosPage) },
      { path: 'pagos', title: 'Pagos', loadComponent: () => import('./pagos').then((m) => m.PagosPage) },
      { path: 'garantias', title: 'Garantías', loadComponent: () => import('./garantias').then((m) => m.GarantiasPage) },
      { path: 'imagenes', title: 'Imágenes', loadComponent: () => import('./imagenes').then((m) => m.ImagenesPage) },
      { path: 'consultas', title: 'Consultas', loadComponent: () => import('./consultas-admin').then((m) => m.ConsultasAdmin) },
      { path: 'reportes', title: 'Reportes', loadComponent: () => import('./reportes-admin').then((m) => m.ReportesAdmin) },
      { path: 'usuarios', title: 'Usuarios', canActivate: [rolGuard('admin')], loadComponent: () => import('./usuarios').then((m) => m.UsuariosPage) },
    ],
  },
];

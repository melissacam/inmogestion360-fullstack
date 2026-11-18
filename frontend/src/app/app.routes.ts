import type { Routes } from '@angular/router';

/** Rutas (RF-10). Cada feature se carga de forma diferida (lazy loading). */
export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
  {
    path: 'dashboard',
    title: 'Dashboard',
    loadComponent: () => import('./features/dashboard/dashboard').then((m) => m.Dashboard),
  },
  {
    path: 'catalogo',
    title: 'Catálogo',
    loadComponent: () => import('./features/catalogo/catalogo').then((m) => m.Catalogo),
  },
  {
    path: 'catalogo/:id',
    title: 'Detalle del inmueble',
    loadComponent: () => import('./features/catalogo/inmueble-detalle').then((m) => m.InmuebleDetalle),
  },
  {
    path: 'mantenimiento',
    title: 'Mantenimiento',
    loadChildren: () => import('./features/mantenimiento/mantenimiento.routes').then((m) => m.MANTENIMIENTO_ROUTES),
  },
  {
    path: 'visitas',
    title: 'Visitas',
    loadComponent: () => import('./features/provisionales').then((m) => m.VisitasPage),
  },
  {
    path: 'consultas',
    title: 'Consultas',
    loadComponent: () => import('./features/provisionales').then((m) => m.ConsultasPage),
  },
  {
    path: 'reportes',
    title: 'Reportes',
    loadComponent: () => import('./features/provisionales').then((m) => m.ReportesPage),
  },
  {
    path: 'reportes/ficha/:id',
    title: 'Ficha del inmueble',
    loadComponent: () => import('./features/provisionales').then((m) => m.FichaPage),
  },
  {
    path: '**',
    title: 'Página no encontrada',
    loadComponent: () => import('./features/not-found/not-found').then((m) => m.NotFound),
  },
];

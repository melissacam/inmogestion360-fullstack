import { inject } from '@angular/core';
import type { Routes } from '@angular/router';
import { AuthService } from './core/auth/auth.service';
import { autenticadoGuard, invitadoGuard, rolGuard } from './core/auth/guards';

/** Secciones de gestión: sólo personal de la inmobiliaria (admin y agente). */
const personal = rolGuard('admin', 'agente');

/**
 * Rutas (RF-10). Cada feature se carga de forma diferida (lazy loading).
 * Públicas: catálogo, detalle y login. El resto exige sesión y rol (guardas de ruta);
 * la autorización real la aplica el backend en cada endpoint.
 */
export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: () => inject(AuthService).inicio() },
  {
    path: 'login',
    title: 'Iniciar sesión',
    canActivate: [invitadoGuard],
    loadComponent: () => import('./features/auth/login').then((m) => m.Login),
  },
  {
    path: 'dashboard',
    title: 'Dashboard',
    canActivate: [personal],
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
    canActivate: [personal],
    loadChildren: () => import('./features/mantenimiento/mantenimiento.routes').then((m) => m.MANTENIMIENTO_ROUTES),
  },
  {
    path: 'visitas',
    canActivate: [personal],
    loadChildren: () => import('./features/visitas/visitas.routes').then((m) => m.VISITAS_ROUTES),
  },
  {
    path: 'consultas',
    title: 'Consultas',
    canActivate: [personal],
    loadComponent: () => import('./features/consultas/consultas').then((m) => m.Consultas),
  },
  {
    path: 'reportes',
    title: 'Reportes',
    canActivate: [personal],
    loadComponent: () => import('./features/reportes/reportes').then((m) => m.Reportes),
  },
  {
    path: 'reportes/ficha/:id',
    title: 'Ficha del inmueble',
    canActivate: [personal],
    loadComponent: () => import('./features/reportes/ficha').then((m) => m.Ficha),
  },
  {
    path: 'admin',
    title: 'Back Office',
    canActivate: [personal],
    loadChildren: () => import('./features/backoffice/backoffice.routes').then((m) => m.BACKOFFICE_ROUTES),
  },
  {
    path: 'mi-cuenta',
    title: 'Mi cuenta',
    canActivate: [autenticadoGuard],
    loadComponent: () => import('./features/cuenta/mi-cuenta').then((m) => m.MiCuenta),
  },
  {
    path: '**',
    title: 'Página no encontrada',
    loadComponent: () => import('./features/not-found/not-found').then((m) => m.NotFound),
  },
];

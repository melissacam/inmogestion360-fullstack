import type { Routes } from '@angular/router';
import { HistorialVisitas, type TipoHistorial } from './historial-visitas';
import { VisitasLista } from './visitas-lista';
import { VisitasShell } from './visitas-shell';

/**
 * /visitas                               agenda general (+ ?nueva=1&inmuebleId=… abre el formulario)
 * /visitas/historial/inmueble?id=…        historial de un inmueble
 * /visitas/historial/cliente?id=…         historial de un cliente
 */
export const VISITAS_ROUTES: Routes = [
  {
    path: '',
    component: VisitasShell,
    children: [
      { path: '', component: VisitasLista, title: 'Visitas' },
      { path: 'historial', pathMatch: 'full', redirectTo: 'historial/inmueble' },
      { path: 'historial/inmueble', component: HistorialVisitas, title: 'Historial por inmueble', data: { tipo: 'inmueble' satisfies TipoHistorial } },
      { path: 'historial/cliente', component: HistorialVisitas, title: 'Historial por cliente', data: { tipo: 'cliente' satisfies TipoHistorial } },
    ],
  },
];

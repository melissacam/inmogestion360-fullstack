import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import type { Routes } from '@angular/router';
import { EnConstruccion } from '../../shared/ui/en-construccion/en-construccion';
import { MantenimientoShell } from './mantenimiento-shell';

/** Provisional (Fase 2): lista/formulario de cada entidad. Se implementa en la Fase 3. */
@Component({
  selector: 'app-mantenimiento-provisional',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [EnConstruccion],
  template: `<app-en-construccion [fase]="3" [titulo]="titulo() + (modo() ? ' · ' + modo() : '')" [items]="['Listado con acciones', 'Formulario con validaciones (requeridas, patrones, condicionales, asíncronas)', 'Confirmación antes de eliminar y motivo del 409 en un toast']" />`,
})
class MantenimientoProvisional {
  readonly titulo = input('');
  readonly modo = input('');
}

const crud = (entidad: string, titulo: string): Routes => [
  { path: entidad, component: MantenimientoProvisional, data: { titulo }, title: titulo },
  { path: `${entidad}/nuevo`, component: MantenimientoProvisional, data: { titulo, modo: 'nuevo' }, title: `Nuevo · ${titulo}` },
  { path: `${entidad}/:id/editar`, component: MantenimientoProvisional, data: { titulo, modo: 'editar' }, title: `Editar · ${titulo}` },
];

export const MANTENIMIENTO_ROUTES: Routes = [
  {
    path: '',
    component: MantenimientoShell,
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'inmuebles' },
      ...crud('inmuebles', 'Inmuebles'),
      ...crud('propietarios', 'Propietarios'),
      ...crud('oficinas', 'Oficinas'),
      ...crud('clientes', 'Clientes'),
    ],
  },
];

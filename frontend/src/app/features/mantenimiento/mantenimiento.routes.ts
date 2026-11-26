import type { CanActivateFn, Routes } from '@angular/router';
import { rolGuard } from '../../core/auth/guards';
import { salirSinGuardarGuard } from '../../shared/forms/salir-sin-guardar.guard';
import { ClienteForm } from './clientes/cliente-form';
import { ClientesLista } from './clientes/clientes-lista';
import { InmuebleForm } from './inmuebles/inmueble-form';
import { InmueblesLista } from './inmuebles/inmuebles-lista';
import { MantenimientoShell } from './mantenimiento-shell';
import { OficinaForm } from './oficinas/oficina-form';
import { OficinasLista } from './oficinas/oficinas-lista';
import { PropietarioForm } from './propietarios/propietario-form';
import { PropietariosLista } from './propietarios/propietarios-lista';
import { UsuariosLista } from './usuarios/usuarios-lista';

const soloAdmin = rolGuard('admin');

/**
 * CRUD de una entidad: listado, alta y edición (`:id` llega como input del componente).
 * `escritura`: guardas de alta/edición (p. ej. las oficinas sólo las gestiona el admin).
 */
const crud = (
  entidad: string,
  titulo: string,
  singular: string,
  lista: Routes[number]['component'],
  form: Routes[number]['component'],
  escritura: CanActivateFn[] = [],
): Routes => [
  { path: entidad, component: lista, title: titulo },
  { path: `${entidad}/nuevo`, component: form, title: `Nuevo · ${singular}`, canActivate: escritura, canDeactivate: [salirSinGuardarGuard] },
  { path: `${entidad}/:id/editar`, component: form, title: `Editar · ${singular}`, canActivate: escritura, canDeactivate: [salirSinGuardarGuard] },
];

export const MANTENIMIENTO_ROUTES: Routes = [
  {
    path: '',
    component: MantenimientoShell,
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'inmuebles' },
      ...crud('inmuebles', 'Inmuebles', 'Inmueble', InmueblesLista, InmuebleForm),
      ...crud('propietarios', 'Propietarios', 'Propietario', PropietariosLista, PropietarioForm),
      ...crud('oficinas', 'Oficinas', 'Oficina', OficinasLista, OficinaForm, [soloAdmin]),
      ...crud('clientes', 'Clientes', 'Cliente', ClientesLista, ClienteForm),
      { path: 'usuarios', component: UsuariosLista, title: 'Usuarios', canActivate: [soloAdmin] },
    ],
  },
];

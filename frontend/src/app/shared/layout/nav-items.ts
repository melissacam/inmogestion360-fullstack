import { computed, inject } from '@angular/core';
import { AuthService } from '../../core/auth/auth.service';
import type { Rol } from '../../core/auth/sesion';
import type { NombreIcono } from '../ui/icon/icon';

export interface ItemNavegacion {
  ruta: string;
  etiqueta: string;
  /** Etiqueta corta para la tab bar móvil. */
  corta: string;
  icono: NombreIcono;
  /** Roles que lo ven; `null` = también visitantes sin sesión. */
  roles: readonly Rol[] | null;
}

const PERSONAL: readonly Rol[] = ['admin', 'agente'];

export const NAVEGACION: readonly ItemNavegacion[] = [
  { ruta: '/admin', etiqueta: 'Back Office', corta: 'Admin', icono: 'briefcase', roles: PERSONAL },
  { ruta: '/dashboard', etiqueta: 'Dashboard', corta: 'Inicio', icono: 'layout-grid', roles: PERSONAL },
  { ruta: '/catalogo', etiqueta: 'Catálogo', corta: 'Catálogo', icono: 'home', roles: null },
  { ruta: '/mantenimiento', etiqueta: 'Mantenimiento', corta: 'Gestión', icono: 'sliders', roles: PERSONAL },
  { ruta: '/visitas', etiqueta: 'Visitas', corta: 'Visitas', icono: 'calendar', roles: PERSONAL },
  { ruta: '/consultas', etiqueta: 'Consultas', corta: 'Consultas', icono: 'search', roles: PERSONAL },
  { ruta: '/reportes', etiqueta: 'Reportes', corta: 'Reportes', icono: 'file-text', roles: PERSONAL },
  { ruta: '/mi-cuenta', etiqueta: 'Mi cuenta', corta: 'Mi cuenta', icono: 'user', roles: ['arrendatario'] },
];

/** Menú según el rol de la sesión (signal). Debe llamarse en contexto de inyección. */
export function navegacionVisible() {
  const auth = inject(AuthService);
  return computed(() => {
    const rol = auth.rol();
    return NAVEGACION.filter((i) => i.roles === null || (rol !== null && i.roles.includes(rol)));
  });
}

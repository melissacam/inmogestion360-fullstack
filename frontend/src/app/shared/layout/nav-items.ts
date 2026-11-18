import type { NombreIcono } from '../ui/icon/icon';

export interface ItemNavegacion {
  ruta: string;
  etiqueta: string;
  /** Etiqueta corta para la tab bar móvil. */
  corta: string;
  icono: NombreIcono;
}

export const NAVEGACION: readonly ItemNavegacion[] = [
  { ruta: '/dashboard', etiqueta: 'Dashboard', corta: 'Inicio', icono: 'layout-grid' },
  { ruta: '/catalogo', etiqueta: 'Catálogo', corta: 'Catálogo', icono: 'home' },
  { ruta: '/mantenimiento', etiqueta: 'Mantenimiento', corta: 'Gestión', icono: 'sliders' },
  { ruta: '/visitas', etiqueta: 'Visitas', corta: 'Visitas', icono: 'calendar' },
  { ruta: '/consultas', etiqueta: 'Consultas', corta: 'Consultas', icono: 'search' },
  { ruta: '/reportes', etiqueta: 'Reportes', corta: 'Reportes', icono: 'file-text' },
];

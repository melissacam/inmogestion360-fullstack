/** Roles del sistema (RF de seguridad). */
export const ROLES = ['admin', 'agente', 'arrendatario'] as const;
export type Rol = (typeof ROLES)[number];

/** Personal interno de la inmobiliaria. */
export const PERSONAL: readonly Rol[] = ['admin', 'agente'];
/** Cualquier usuario autenticado. */
export const TODOS: readonly Rol[] = ROLES;

export const ETIQUETA_ROL: Record<Rol, string> = {
  admin: 'Administrador',
  agente: 'Agente',
  arrendatario: 'Arrendatario',
};

/** Contenido firmado del JWT (sin datos personales: solo lo necesario para autorizar). */
export interface JwtPayload {
  sub: string;
  rol: Rol;
  oficinaId?: string;
  arrendatarioId?: string;
}

/** Usuario autenticado que los guards dejan en `request.user` (datos frescos de la BD). */
export interface UsuarioAutenticado extends JwtPayload {
  email: string;
  nombres: string;
}

export const esPersonal = (u: Pick<UsuarioAutenticado, 'rol'> | null | undefined): boolean => !!u && PERSONAL.includes(u.rol);

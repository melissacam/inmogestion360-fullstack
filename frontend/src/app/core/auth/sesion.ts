/** Roles del sistema (coinciden con el backend). */
export type Rol = 'admin' | 'agente' | 'arrendatario';

export const PERSONAL: readonly Rol[] = ['admin', 'agente'];
export const ROLES: readonly Rol[] = ['admin', 'agente', 'arrendatario'];

export const ETIQUETA_ROL: Record<Rol, string> = {
  admin: 'Administrador',
  agente: 'Agente',
  arrendatario: 'Arrendatario',
};

export interface OficinaResumen {
  _id: string;
  codigo: string;
  nombre: string;
  ciudad: string;
}

/** Perfil que devuelven `POST /auth/login` y `GET /auth/me` (nunca incluye el hash de la contraseña). */
export interface Perfil {
  _id: string;
  email: string;
  nombres: string;
  rol: Rol;
  oficinaId: string | null;
  oficina: OficinaResumen | null;
  arrendatarioId: string | null;
  ultimoAcceso: string | null;
}

export interface Sesion {
  accessToken: string;
  tokenType: 'Bearer';
  /** ISO: instante en que expira el JWT. */
  expiraEn: string;
  usuario: Perfil;
}

/** Usuario tal como lo lista `GET /usuarios` (gestión, sólo admin). */
export interface Usuario {
  _id: string;
  email: string;
  nombres: string;
  rol: Rol;
  oficinaId: string | null;
  oficina?: OficinaResumen | null;
  arrendatarioId: string | null;
  activo: boolean;
  ultimoAcceso: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface UsuarioDatos {
  email?: string;
  nombres?: string;
  password?: string;
  rol?: Rol;
  oficinaId?: string | null;
  activo?: boolean;
}

/** Iniciales para el avatar ("Carolina Maldonado" → "CM"). */
export const iniciales = (nombre: string) =>
  nombre
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join('');

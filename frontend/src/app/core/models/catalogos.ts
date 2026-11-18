/**
 * Catálogos del dominio con sus etiquetas para la UI.
 * Deben coincidir con backend/src/models/constants.ts.
 */
export const TIPOS_INMUEBLE = ['casa', 'departamento', 'villa', 'local', 'oficina'] as const;
export type TipoInmueble = (typeof TIPOS_INMUEBLE)[number];

export const ESTADOS_INMUEBLE = ['disponible', 'reservado', 'vendido', 'alquilado', 'inactivo'] as const;
export type EstadoInmueble = (typeof ESTADOS_INMUEBLE)[number];
export const ESTADOS_SIN_VISITAS: readonly EstadoInmueble[] = ['vendido', 'inactivo'];

export const MODALIDADES = ['venta', 'alquiler', 'ambas'] as const;
export type Modalidad = (typeof MODALIDADES)[number];

export const EQUIPAMIENTO_VILLA = [
  'piscina',
  'jardin',
  'seguridad_24h',
  'bbq',
  'area_social',
  'gimnasio',
  'cancha',
  'cuarto_servicio',
  'terraza',
  'generador',
] as const;
export type EquipamientoVilla = (typeof EQUIPAMIENTO_VILLA)[number];

export const ACONDICIONAMIENTOS = ['sin_acondicionar', 'parcial', 'completo'] as const;
export type Acondicionamiento = (typeof ACONDICIONAMIENTOS)[number];

export const ESTADOS_VISITA = ['programada', 'reprogramada', 'realizada', 'cancelada'] as const;
export type EstadoVisita = (typeof ESTADOS_VISITA)[number];
export const ESTADOS_VISITA_ACTIVOS: readonly EstadoVisita[] = ['programada', 'reprogramada'];

export type AccionHistorial = 'creada' | 'reprogramada' | 'cancelada' | 'realizada' | 'actualizada' | 'inmueble_eliminado';

/** Horario de atención y franjas (regla 4; mismo criterio que el backend). */
export const HORARIO = { apertura: '08:00', ultimaFranja: '17:30', minutosFranja: 30 } as const;

export const PATRONES = {
  referencia: /^INM-[A-Z]{2,5}-\d{3,4}$/,
  codigoOficina: /^OF-[A-Z]{2,5}$/,
  cedula: /^\d{10}$/,
  telefono: /^(\+593\d{8,9}|0\d{8,9})$/,
} as const;

// ── Etiquetas ──
export const ETIQUETA_TIPO: Record<TipoInmueble, string> = {
  casa: 'Casa',
  departamento: 'Departamento',
  villa: 'Villa',
  local: 'Local comercial',
  oficina: 'Oficina',
};

export const ETIQUETA_ESTADO: Record<EstadoInmueble, string> = {
  disponible: 'Disponible',
  reservado: 'Reservado',
  vendido: 'Vendido',
  alquilado: 'Alquilado',
  inactivo: 'Inactivo',
};

export const ETIQUETA_MODALIDAD: Record<Modalidad, string> = {
  venta: 'Venta',
  alquiler: 'Alquiler',
  ambas: 'Venta y alquiler',
};

export const ETIQUETA_EQUIPAMIENTO: Record<EquipamientoVilla, string> = {
  piscina: 'Piscina',
  jardin: 'Jardín',
  seguridad_24h: 'Seguridad 24 h',
  bbq: 'Área BBQ',
  area_social: 'Área social',
  gimnasio: 'Gimnasio',
  cancha: 'Cancha',
  cuarto_servicio: 'Cuarto de servicio',
  terraza: 'Terraza',
  generador: 'Generador',
};

export const ETIQUETA_ACONDICIONAMIENTO: Record<Acondicionamiento, string> = {
  sin_acondicionar: 'Sin acondicionar',
  parcial: 'Parcial',
  completo: 'Completo',
};

export const ETIQUETA_ESTADO_VISITA: Record<EstadoVisita, string> = {
  programada: 'Programada',
  reprogramada: 'Reprogramada',
  realizada: 'Realizada',
  cancelada: 'Cancelada',
};

export type TonoBadge = 'success' | 'warning' | 'danger' | 'info' | 'accent' | 'neutral';

export const TONO_ESTADO: Record<EstadoInmueble, TonoBadge> = {
  disponible: 'success',
  reservado: 'warning',
  vendido: 'info',
  alquilado: 'accent',
  inactivo: 'neutral',
};

export const TONO_ESTADO_VISITA: Record<EstadoVisita, TonoBadge> = {
  programada: 'info',
  reprogramada: 'warning',
  realizada: 'success',
  cancelada: 'danger',
};

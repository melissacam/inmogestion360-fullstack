/** Catálogos del dominio, compartidos por esquemas Mongoose, DTO y servicios. */
export const TIPOS_INMUEBLE = ['casa', 'departamento', 'villa', 'local', 'oficina'] as const;
export type TipoInmueble = (typeof TIPOS_INMUEBLE)[number];

/**
 * RF-17: estados del inmueble. `inactivo` (Fase 1) pasa a `mantenimiento`.
 * `alquilado` lo fija el sistema al activar un contrato; `mantenimiento` y `reservado` son manuales.
 */
export const ESTADOS_INMUEBLE = ['disponible', 'reservado', 'alquilado', 'vendido', 'mantenimiento'] as const;
export type EstadoInmueble = (typeof ESTADOS_INMUEBLE)[number];

/** Estados en los que un inmueble NO admite nuevas visitas (regla 4). */
export const ESTADOS_SIN_VISITAS: readonly EstadoInmueble[] = ['vendido', 'mantenimiento'];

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

/** Visitas "activas": ocupan la franja horaria y bloquean borrados (reglas 5 y 6). */
export const ESTADOS_VISITA_ACTIVOS = ['programada', 'reprogramada'] as const satisfies readonly EstadoVisita[];

export const ACCIONES_HISTORIAL = [
  'creada',
  'reprogramada',
  'cancelada',
  'realizada',
  'actualizada',
  'inmueble_eliminado',
] as const;
export type AccionHistorial = (typeof ACCIONES_HISTORIAL)[number];

/**
 * Horario de atención (regla 4). Las visitas se agendan en franjas de 30 min
 * para que "misma hora" (regla 5) sea un concepto preciso.
 */
export const HORARIO = {
  apertura: '08:00',
  cierre: '18:00',
  minutosFranja: 30,
  zonaHoraria: 'America/Guayaquil',
  diasMaxAnticipacion: 365,
} as const;

/** Patrones compartidos. */
export const PATRONES = {
  referencia: /^INM-[A-Z]{2,5}-\d{3,4}$/,
  codigoOficina: /^OF-[A-Z]{2,5}$/,
  cedula: /^\d{10}$/,
  telefono: /^(\+593\d{8,9}|0\d{8,9})$/,
  fecha: /^\d{4}-\d{2}-\d{2}$/,
  hora: /^([01]\d|2[0-3]):[0-5]\d$/,
  objectId: /^[a-f\d]{24}$/i,
} as const;

// ─────────────────────────── Fase 2: arrendamiento ───────────────────────────

export const ESTADOS_ARRENDATARIO = ['activo', 'inactivo'] as const;
export type EstadoArrendatario = (typeof ESTADOS_ARRENDATARIO)[number];

export const ESTADOS_CONTRATO = ['pendiente', 'activo', 'finalizado', 'cancelado'] as const;
export type EstadoContrato = (typeof ESTADOS_CONTRATO)[number];

export const ESTADOS_PAGO = ['pendiente', 'parcial', 'pagado', 'vencido'] as const;
export type EstadoPago = (typeof ESTADOS_PAGO)[number];

export const METODOS_PAGO = ['efectivo', 'transferencia', 'deposito', 'tarjeta', 'cheque'] as const;
export type MetodoPago = (typeof METODOS_PAGO)[number];

export const TIPOS_MOVIMIENTO_GARANTIA = ['recepcion', 'descuento', 'devolucion'] as const;
export type TipoMovimientoGarantia = (typeof TIPOS_MOVIMIENTO_GARANTIA)[number];

/** Código de contrato CTR-AAAA-NNNN. */
export const PATRON_CODIGO_CONTRATO = /^CTR-\d{4}-\d{4}$/;

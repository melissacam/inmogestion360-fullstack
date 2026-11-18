import type {
  AccionHistorial,
  Acondicionamiento,
  EquipamientoVilla,
  EstadoInmueble,
  EstadoVisita,
  Modalidad,
  TipoInmueble,
} from './catalogos';

/** Toda entidad persistida tiene `_id` y marcas de tiempo (ISO). */
export interface Entidad {
  readonly _id: string;
  readonly createdAt?: string;
  readonly updatedAt?: string;
}

// ── Oficina ──
export interface OficinaDatos {
  codigo: string;
  nombre: string;
  ciudad: string;
  canton: string;
  direccion: string;
  telefono: string;
  email: string;
  responsable: string;
}
export interface Oficina extends Entidad, OficinaDatos {}

// ── Personas ──
interface PersonaDatos {
  cedula: string;
  nombres: string;
  apellidos: string;
  telefono: string;
  email: string;
}
export interface PropietarioDatos extends PersonaDatos {
  direccion: string;
}
export interface Propietario extends Entidad, PropietarioDatos {}

export interface Preferencias {
  tipos: TipoInmueble[];
  ciudades: string[];
  modalidad: Modalidad | null;
  presupuestoMax: number | null;
  notas: string;
}
export interface ClienteDatos extends PersonaDatos {
  preferencias: Preferencias | null;
}
export interface Cliente extends Entidad, ClienteDatos {}

// ── Value objects embebidos ──
export interface Precio {
  venta?: number | null;
  alquilerMensual?: number | null;
  moneda: 'USD';
}
export interface Imagen {
  url: string;
  descripcion: string;
  orden: number;
}

// ── Inmueble: clase base + subclases como unión discriminada por `tipo` ──
export interface InmuebleBaseDatos {
  referencia: string;
  superficie: number;
  direccion: string;
  ciudad: string;
  canton: string;
  zona: string;
  descripcion: string;
  estado: EstadoInmueble;
  modalidad: Modalidad;
  precio: Precio;
  imagenPrincipal: string;
  galeria: Imagen[];
  propietarioId: string;
  oficinaResponsableId: string;
  oficinaLlavesId: string | null;
}

export interface CasaDatos extends InmuebleBaseDatos {
  tipo: 'casa';
  habitaciones: number;
  banos: number;
  plantas: number;
  garaje: boolean;
  patio: boolean;
}
export interface DepartamentoDatos extends InmuebleBaseDatos {
  tipo: 'departamento';
  piso: number;
  habitaciones: number;
  banos: number;
  ascensor: boolean;
  alicuota: number;
}
export interface VillaDatos extends InmuebleBaseDatos {
  tipo: 'villa';
  superficieParcela: number;
  urbanizacion: string;
  habitaciones: number;
  banos: number;
  cocinas: number;
  equipamiento: EquipamientoVilla[];
}
export interface LocalComercialDatos extends InmuebleBaseDatos {
  tipo: 'local';
  numeroAccesos: number;
  acondicionamiento: Acondicionamiento;
  vitrina: boolean;
  banos: number;
}
export interface EspacioOficinaDatos extends InmuebleBaseDatos {
  tipo: 'oficina';
  puestosTrabajo: number;
  salasReunion: number;
  parqueaderos: number;
  amoblada: boolean;
}

/** Cuerpo que se envía al crear/editar (sin _id ni timestamps). */
export type InmuebleDatos = CasaDatos | DepartamentoDatos | VillaDatos | LocalComercialDatos | EspacioOficinaDatos;

/** Inmueble persistido: unión discriminada → `if (i.tipo === 'villa') i.equipamiento` está tipado. */
export type Inmueble = InmuebleDatos & Entidad;
export type InmueblePorTipo<T extends TipoInmueble> = Extract<Inmueble, { tipo: T }>;

/** Detalle con relaciones pobladas (GET /inmuebles/:id). */
export type InmuebleDetalle = Inmueble & {
  propietario: Propietario | null;
  oficinaResponsable: Oficina | null;
  oficinaLlaves: Oficina | null;
};

// ── Visita ──
export interface CambioVisita {
  fecha: string;
  accion: AccionHistorial;
  detalle: string;
  anterior: { fecha?: string; hora?: string; estado?: EstadoVisita } | null;
}

export interface Visita extends Entidad {
  inmuebleId: string;
  clienteId: string;
  fecha: string; // YYYY-MM-DD
  hora: string; // HH:mm
  estado: EstadoVisita;
  comentario: string;
  calificacion: number | null;
  motivoCancelacion: string;
  historialCambios: CambioVisita[];
  inmuebleEliminado: boolean;
  inmuebleSnapshot: { referencia: string; tipo: TipoInmueble; direccion: string; ciudad: string } | null;
}

export interface CrearVisitaDatos {
  inmuebleId: string;
  clienteId: string;
  fecha: string;
  hora: string;
  comentario?: string;
}

export interface MotivoAgenda {
  code: string;
  campo: string;
  mensaje: string;
  conflicto?: { visitaId: string; fecha?: string; hora?: string; estado: EstadoVisita };
}

/** GET /visitas/disponibilidad con `hora`: ¿se puede usar esa franja? */
export interface Disponibilidad {
  disponible: boolean;
  motivos: MotivoAgenda[];
}

/** Estado de una franja de 30 min en el selector del formulario. */
export type EstadoFranja = 'libre' | 'ocupada' | 'cliente' | 'actual' | 'pasada' | 'fuera';

export interface FranjaDia {
  hora: string;
  disponible: boolean;
  estado: EstadoFranja;
  mensaje: string;
  conflicto?: { visitaId: string; estado: EstadoVisita };
}

/** GET /visitas/disponibilidad sin `hora`: las 20 franjas del día. */
export interface DisponibilidadDia {
  fecha: string;
  /** Problemas que afectan al día entero (fecha pasada, inmueble vendido…). */
  motivos: MotivoAgenda[];
  libres: number;
  franjas: FranjaDia[];
}

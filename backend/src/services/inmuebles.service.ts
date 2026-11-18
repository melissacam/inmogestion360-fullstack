import mongoose, { type FilterQuery, type SortOrder } from 'mongoose';
import { ESTADOS_SIN_VISITAS, ESTADOS_VISITA_ACTIVOS, type Modalidad } from '../models/constants.js';
import { InmuebleModel, modeloPorTipo, type IInmueble } from '../models/inmueble.model.js';
import { OficinaModel } from '../models/oficina.model.js';
import { PropietarioModel } from '../models/propietario.model.js';
import { VisitaModel } from '../models/visita.model.js';
import type { InmuebleBody, InmuebleQuery } from '../schemas/inmueble.schema.js';
import { HttpError } from '../utils/http-error.js';
import { asegurarUnico, escaparRegex, igualSinMayusculas, obtenerOFallar } from './helpers.js';

const POPULATE_RELACIONES = ['propietario', 'oficinaResponsable', 'oficinaLlaves'];

const ORDEN: Record<NonNullable<InmuebleQuery['sort']>, Record<string, SortOrder>> = {
  precioVenta: { 'precio.venta': 1 },
  '-precioVenta': { 'precio.venta': -1 },
  precioAlquiler: { 'precio.alquilerMensual': 1 },
  '-precioAlquiler': { 'precio.alquilerMensual': -1 },
  superficie: { superficie: 1 },
  '-superficie': { superficie: -1 },
  referencia: { referencia: 1 },
  '-createdAt': { createdAt: -1 },
};

/**
 * Semántica del filtro de modalidad: "venta" significa "se puede comprar",
 * por eso incluye los inmuebles en modalidad "ambas" (igual con alquiler).
 */
export function modalidadesCompatibles(modalidades: readonly Modalidad[]): Modalidad[] {
  const set = new Set<Modalidad>();
  for (const m of modalidades) {
    set.add(m);
    if (m !== 'ambas') set.add('ambas');
  }
  return [...set];
}

function rango(min?: number, max?: number): Record<string, number> | undefined {
  if (min == null && max == null) return undefined;
  return { ...(min != null ? { $gte: min } : {}), ...(max != null ? { $lte: max } : {}) };
}

function construirFiltro(q: InmuebleQuery): FilterQuery<IInmueble> {
  const and: FilterQuery<IInmueble>[] = [];
  if (q.ciudad) and.push({ ciudad: igualSinMayusculas(q.ciudad) });
  if (q.canton) and.push({ canton: igualSinMayusculas(q.canton) });
  if (q.zona) and.push({ zona: new RegExp(escaparRegex(q.zona), 'i') });
  if (q.tipo?.length) and.push({ tipo: { $in: q.tipo } });
  if (q.modalidad?.length) and.push({ modalidad: { $in: modalidadesCompatibles(q.modalidad) } });
  if (q.estado?.length) and.push({ estado: { $in: q.estado } });

  const precio = rango(q.precioMin, q.precioMax);
  if (precio) {
    if (q.operacion === 'venta') and.push({ 'precio.venta': precio });
    else if (q.operacion === 'alquiler') and.push({ 'precio.alquilerMensual': precio });
    else and.push({ $or: [{ 'precio.venta': precio }, { 'precio.alquilerMensual': precio }] });
  }
  const sup = rango(q.supMin, q.supMax);
  if (sup) and.push({ superficie: sup });
  if (q.habitacionesMin != null) and.push({ habitaciones: { $gte: q.habitacionesMin } } as FilterQuery<IInmueble>);
  if (q.equipamiento?.length) and.push({ equipamiento: { $all: q.equipamiento } } as FilterQuery<IInmueble>);

  if (q.q) {
    const re = new RegExp(escaparRegex(q.q), 'i');
    and.push({ $or: ['referencia', 'direccion', 'ciudad', 'canton', 'zona', 'descripcion'].map((campo) => ({ [campo]: re })) });
  }
  return and.length ? { $and: and } : {};
}

/** Las relaciones del body deben existir (no se confía en el frontend). */
async function validarRelaciones(data: InmuebleBody): Promise<void> {
  const [propietario, responsable, llaves] = await Promise.all([
    PropietarioModel.exists({ _id: data.propietarioId }),
    OficinaModel.exists({ _id: data.oficinaResponsableId }),
    data.oficinaLlavesId ? OficinaModel.exists({ _id: data.oficinaLlavesId }) : Promise.resolve(true),
  ]);
  const faltantes = [
    !propietario && { campo: 'propietarioId', mensaje: 'El propietario indicado no existe' },
    !responsable && { campo: 'oficinaResponsableId', mensaje: 'La oficina responsable indicada no existe' },
    !llaves && { campo: 'oficinaLlavesId', mensaje: 'La oficina de custodia de llaves indicada no existe' },
  ].filter(Boolean);
  if (faltantes.length) throw new HttpError(400, 'REFERENCE_NOT_FOUND', 'Alguna relación del inmueble no existe', faltantes);
}

async function visitasActivas(inmuebleId: string, session?: mongoose.ClientSession) {
  return VisitaModel.find({ inmuebleId, estado: { $in: ESTADOS_VISITA_ACTIVOS } })
    .select('fecha hora estado clienteId')
    .sort({ fecha: 1, hora: 1 })
    .session(session ?? null)
    .lean();
}

export const inmueblesService = {
  async listar(q: InmuebleQuery) {
    const orden = q.sort ? ORDEN[q.sort] : { referencia: 1 as SortOrder };
    return InmuebleModel.find(construirFiltro(q)).sort(orden).lean();
  },

  async obtener(id: string) {
    const inmueble = await InmuebleModel.findById(id).populate(POPULATE_RELACIONES);
    if (!inmueble) throw HttpError.notFound('Inmueble no encontrado', { id });
    return inmueble;
  },

  async referenciaDisponible(referencia: string, excluirId?: string) {
    const filtro: FilterQuery<IInmueble> = { referencia };
    if (excluirId) filtro._id = { $ne: excluirId };
    return !(await InmuebleModel.exists(filtro));
  },

  async crear(data: InmuebleBody) {
    await asegurarUnico(InmuebleModel, 'referencia', data.referencia, 'la referencia');
    await validarRelaciones(data);
    const doc = await modeloPorTipo(data.tipo).create(data);
    return inmueblesService.obtener(String(doc._id));
  },

  async actualizar(id: string, data: InmuebleBody) {
    const actual = await obtenerOFallar(InmuebleModel, id, 'Inmueble');
    if (actual.tipo !== data.tipo) {
      throw new HttpError(400, 'INVALID_STATE', `El tipo de un inmueble no puede cambiarse (actual: ${actual.tipo}). Cree uno nuevo.`, {
        campo: 'tipo',
      });
    }
    await asegurarUnico(InmuebleModel, 'referencia', data.referencia, 'la referencia', id);
    await validarRelaciones(data);

    // Coherencia con la regla 4: un inmueble que pasa a vendido/inactivo no puede conservar visitas activas.
    if (data.estado !== actual.estado && ESTADOS_SIN_VISITAS.includes(data.estado)) {
      const activas = await visitasActivas(id);
      if (activas.length) {
        throw HttpError.conflict(
          `No se puede marcar como "${data.estado}": tiene ${activas.length} visita(s) activa(s). Cancélelas o márquelas como realizadas primero.`,
          { total: activas.length, visitas: activas },
          'INTEGRITY',
        );
      }
    }

    actual.set(data);
    await actual.save();
    return inmueblesService.obtener(id);
  },

  /**
   * Reglas 6 y 7. No se elimina con visitas activas (409). Si sólo tiene visitas
   * históricas (realizadas/canceladas), éstas SE CONSERVAN marcadas como
   * `inmuebleEliminado` con una copia mínima del inmueble, para no perder el
   * historial del cliente. Todo ocurre en una transacción.
   */
  async eliminar(id: string) {
    const inmueble = await obtenerOFallar(InmuebleModel, id, 'Inmueble');
    const session = await mongoose.startSession();
    let historicas = 0;
    try {
      await session.withTransaction(async () => {
        const activas = await visitasActivas(id, session);
        if (activas.length) {
          throw HttpError.conflict(
            `No se puede eliminar ${inmueble.referencia}: tiene ${activas.length} visita(s) activa(s) (${activas
              .map((v) => `${v.fecha} ${v.hora}`)
              .join(', ')}). Cancélelas o reprográmelas primero.`,
            { total: activas.length, visitas: activas },
            'INTEGRITY',
          );
        }
        const r = await VisitaModel.updateMany(
          { inmuebleId: inmueble._id },
          {
            $set: {
              inmuebleEliminado: true,
              inmuebleSnapshot: {
                referencia: inmueble.referencia,
                tipo: inmueble.tipo,
                direccion: inmueble.direccion,
                ciudad: inmueble.ciudad,
              },
            },
            $push: {
              historialCambios: {
                fecha: new Date(),
                accion: 'inmueble_eliminado',
                detalle: `El inmueble ${inmueble.referencia} fue eliminado; la visita se conserva como historial`,
              },
            },
          },
          { session },
        );
        historicas = r.modifiedCount;
        await InmuebleModel.deleteOne({ _id: inmueble._id }, { session });
      });
    } finally {
      await session.endSession();
    }
    return { _id: inmueble._id, referencia: inmueble.referencia, visitasHistoricasConservadas: historicas };
  },

  /** Datos completos para la ficha imprimible (RF-09). */
  async ficha(id: string) {
    const inmueble = await inmueblesService.obtener(id);
    const visitas = await VisitaModel.find({ inmuebleId: id })
      .sort({ fecha: -1, hora: -1 })
      .populate({ path: 'cliente', select: 'nombres apellidos cedula telefono email' });
    const calificadas = visitas.filter((v) => v.calificacion != null);
    const resumen = {
      total: visitas.length,
      porEstado: visitas.reduce<Record<string, number>>((acc, v) => ({ ...acc, [v.estado]: (acc[v.estado] ?? 0) + 1 }), {}),
      calificacionPromedio: calificadas.length
        ? Math.round((calificadas.reduce((s, v) => s + (v.calificacion ?? 0), 0) / calificadas.length) * 10) / 10
        : null,
    };
    return { inmueble, visitas, resumen };
  },
};

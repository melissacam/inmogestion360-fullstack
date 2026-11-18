import type { FilterQuery } from 'mongoose';
import { ClienteModel } from '../models/cliente.model.js';
import { ESTADOS_SIN_VISITAS, ESTADOS_VISITA_ACTIVOS, HORARIO, type EstadoVisita } from '../models/constants.js';
import { InmuebleModel } from '../models/inmueble.model.js';
import { VisitaModel, type IVisita, type VisitaDoc } from '../models/visita.model.js';
import type {
  CrearVisitaBody,
  DisponibilidadQuery,
  EstadoVisitaBody,
  FranjaQuery,
  ReprogramarVisitaBody,
  VisitaQuery,
} from '../schemas/visita.schema.js';
import { HttpError, type ErrorCode } from '../utils/http-error.js';
import { ahoraEcuador, franjasDelHorario, sumarDias, validarFranja } from '../utils/tiempo.js';
import { obtenerOFallar } from './helpers.js';

interface Problema {
  status: number;
  code: ErrorCode;
  campo: string;
  mensaje: string;
  conflicto?: { visitaId: unknown; fecha: string; hora: string; estado: EstadoVisita };
}

const esActiva = (estado: EstadoVisita): boolean => (ESTADOS_VISITA_ACTIVOS as readonly string[]).includes(estado);

/** Regla 4 (referencias): cliente e inmueble existen y el inmueble admite visitas. */
async function problemasDeReferencias(p: Pick<DisponibilidadQuery, 'inmuebleId' | 'clienteId'>): Promise<Problema[]> {
  const problemas: Problema[] = [];
  const [inmueble, cliente] = await Promise.all([
    InmuebleModel.findById(p.inmuebleId).select('referencia estado').lean(),
    p.clienteId ? ClienteModel.findById(p.clienteId).select('nombres apellidos').lean() : Promise.resolve(undefined),
  ]);

  if (!inmueble) {
    problemas.push({ status: 400, code: 'REFERENCE_NOT_FOUND', campo: 'inmuebleId', mensaje: 'El inmueble indicado no existe' });
  } else if (ESTADOS_SIN_VISITAS.includes(inmueble.estado)) {
    problemas.push({
      status: 409,
      code: 'INVALID_STATE',
      campo: 'inmuebleId',
      mensaje: `No se programan visitas a ${inmueble.referencia}: su estado es "${inmueble.estado}"`,
    });
  }
  if (cliente === null) {
    problemas.push({ status: 400, code: 'REFERENCE_NOT_FOUND', campo: 'clienteId', mensaje: 'El cliente indicado no existe' });
  }
  return problemas;
}

/**
 * Evalúa TODAS las reglas de agenda (4 y 5) para UNA franja y devuelve la lista de problemas.
 * La usa tanto el endpoint de disponibilidad (consulta previa del frontend)
 * como crear/reprogramar (validación definitiva en el backend).
 */
async function evaluarFranja(p: FranjaQuery): Promise<Problema[]> {
  const problemas: Problema[] = [];

  const errorFranja = validarFranja(p.fecha, p.hora);
  if (errorFranja) problemas.push({ status: 400, code: 'VALIDATION_ERROR', campo: 'fecha', mensaje: errorFranja });
  problemas.push(...(await problemasDeReferencias(p)));

  const excluir = p.excluirVisitaId ? { _id: { $ne: p.excluirVisitaId } } : {};
  const activa = { estado: { $in: ESTADOS_VISITA_ACTIVOS } };

  const [choqueInmueble, choqueCliente] = await Promise.all([
    VisitaModel.findOne({ inmuebleId: p.inmuebleId, fecha: p.fecha, hora: p.hora, ...activa, ...excluir }).lean(),
    p.clienteId ? VisitaModel.findOne({ clienteId: p.clienteId, fecha: p.fecha, hora: p.hora, ...activa, ...excluir }).lean() : null,
  ]);
  if (choqueInmueble) {
    problemas.push({
      status: 409,
      code: 'SCHEDULE_CONFLICT',
      campo: 'hora',
      mensaje: `El inmueble ya tiene una visita ${choqueInmueble.estado} el ${p.fecha} a las ${p.hora}`,
      conflicto: { visitaId: choqueInmueble._id, fecha: choqueInmueble.fecha, hora: choqueInmueble.hora, estado: choqueInmueble.estado },
    });
  }
  if (choqueCliente && String(choqueCliente._id) !== String(choqueInmueble?._id)) {
    problemas.push({
      status: 409,
      code: 'SCHEDULE_CONFLICT',
      campo: 'hora',
      mensaje: `El cliente ya tiene otra visita activa el ${p.fecha} a las ${p.hora}`,
      conflicto: { visitaId: choqueCliente._id, fecha: choqueCliente.fecha, hora: choqueCliente.hora, estado: choqueCliente.estado },
    });
  }
  return problemas;
}

export type EstadoFranja = 'libre' | 'ocupada' | 'cliente' | 'actual' | 'pasada' | 'fuera';

/**
 * Estado de las 20 franjas de un día (08:00–17:30) para un inmueble (y cliente):
 * - `ocupada`: el inmueble ya tiene una visita activa (regla 5).
 * - `cliente`: el cliente ya tiene otra visita activa a esa hora.
 * - `actual`: franja de la propia visita al reprogramar.
 * - `pasada` / `fuera`: ya pasó o supera la anticipación máxima (regla 4).
 * `motivos` recoge problemas que afectan al día entero (inmueble vendido, cliente inexistente…).
 */
async function franjasDelDia(q: DisponibilidadQuery) {
  const ahora = ahoraEcuador();
  const motivos = (await problemasDeReferencias(q)).map(({ code, campo, mensaje }) => ({ code, campo, mensaje }));
  if (q.fecha < ahora.fecha) {
    motivos.push({ code: 'VALIDATION_ERROR', campo: 'fecha', mensaje: 'No se pueden programar visitas en el pasado' });
  } else if (q.fecha > sumarDias(ahora.fecha, HORARIO.diasMaxAnticipacion)) {
    motivos.push({
      code: 'VALIDATION_ERROR',
      campo: 'fecha',
      mensaje: `Solo se pueden programar visitas con hasta ${HORARIO.diasMaxAnticipacion} días de anticipación`,
    });
  }

  const excluir = q.excluirVisitaId ? { _id: { $ne: q.excluirVisitaId } } : {};
  const activa = { estado: { $in: ESTADOS_VISITA_ACTIVOS } };
  const [delInmueble, delCliente, propia] = await Promise.all([
    VisitaModel.find({ inmuebleId: q.inmuebleId, fecha: q.fecha, ...activa, ...excluir }).select('hora estado').lean(),
    q.clienteId ? VisitaModel.find({ clienteId: q.clienteId, fecha: q.fecha, ...activa, ...excluir }).select('hora estado').lean() : [],
    q.excluirVisitaId ? VisitaModel.findById(q.excluirVisitaId).select('fecha hora').lean() : null,
  ]);

  const franjas = franjasDelHorario().map((hora) => {
    const no = (estado: EstadoFranja, mensaje: string, choque?: { _id: unknown; estado: EstadoVisita }) => ({
      hora,
      disponible: false,
      estado,
      mensaje,
      ...(choque ? { conflicto: { visitaId: choque._id, estado: choque.estado } } : {}),
    });
    if (propia && propia.fecha === q.fecha && propia.hora === hora) return no('actual', 'Franja actual de la visita');
    if (`${q.fecha} ${hora}` <= `${ahora.fecha} ${ahora.hora}`) return no('pasada', 'Esta hora ya pasó');
    const error = validarFranja(q.fecha, hora, ahora);
    if (error) return no('fuera', error);
    const choque = delInmueble.find((v) => v.hora === hora);
    if (choque) return no('ocupada', `El inmueble ya tiene una visita ${choque.estado} a las ${hora}`, choque);
    const choqueCliente = delCliente.find((v) => v.hora === hora);
    if (choqueCliente) return no('cliente', `El cliente ya tiene otra visita ${choqueCliente.estado} a las ${hora}`, choqueCliente);
    return { hora, disponible: !motivos.length, estado: 'libre' as EstadoFranja, mensaje: 'Libre' };
  });

  return { fecha: q.fecha, motivos, libres: franjas.filter((f) => f.disponible).length, franjas };
}

/** Lanza el problema más relevante: primero los de datos (400), luego los conflictos (409). */
function lanzarSiHayProblemas(problemas: Problema[]): void {
  if (!problemas.length) return;
  const principal = [...problemas].sort((a, b) => a.status - b.status)[0];
  throw new HttpError(
    principal.status,
    principal.code,
    principal.mensaje,
    problemas.map(({ campo, mensaje, conflicto }) => ({ campo, mensaje, ...(conflicto ? { conflicto } : {}) })),
  );
}

function exigirActiva(visita: VisitaDoc, accion: string): void {
  if (!esActiva(visita.estado)) {
    throw HttpError.conflict(`No se puede ${accion} una visita en estado "${visita.estado}"`, { estado: visita.estado }, 'INVALID_STATE');
  }
}

export const visitasService = {
  listar(q: VisitaQuery) {
    const f: FilterQuery<IVisita> = {};
    if (q.inmuebleId) f.inmuebleId = q.inmuebleId;
    if (q.clienteId) f.clienteId = q.clienteId;
    if (q.estado?.length) f.estado = { $in: q.estado };
    if (q.desde || q.hasta) f.fecha = { ...(q.desde ? { $gte: q.desde } : {}), ...(q.hasta ? { $lte: q.hasta } : {}) };
    return VisitaModel.find(f).sort({ fecha: 1, hora: 1 }).lean();
  },

  async obtener(id: string) {
    const visita = await VisitaModel.findById(id).populate([
      { path: 'inmueble', select: 'referencia tipo direccion ciudad zona estado imagenPrincipal' },
      { path: 'cliente', select: 'nombres apellidos cedula telefono email' },
    ]);
    if (!visita) throw HttpError.notFound('Visita no encontrada', { id });
    return visita;
  },

  /** Con `hora`: una franja (¿se puede guardar?). Sin `hora`: el día completo para el selector de franjas. */
  async disponibilidad(q: DisponibilidadQuery) {
    if (!q.hora) return franjasDelDia(q);
    const problemas = await evaluarFranja({ ...q, hora: q.hora });
    return {
      disponible: problemas.length === 0,
      motivos: problemas.map(({ code, campo, mensaje, conflicto }) => ({ code, campo, mensaje, ...(conflicto ? { conflicto } : {}) })),
    };
  },

  async crear(data: CrearVisitaBody) {
    lanzarSiHayProblemas(await evaluarFranja(data));
    // El índice único parcial cubre la condición de carrera (dos peticiones simultáneas → E11000 → 409).
    const visita = await VisitaModel.create({
      ...data,
      estado: 'programada',
      historialCambios: [{ accion: 'creada', detalle: `Visita programada para el ${data.fecha} a las ${data.hora}` }],
    });
    return visitasService.obtener(String(visita._id));
  },

  async reprogramar(id: string, data: ReprogramarVisitaBody) {
    const visita = await obtenerOFallar(VisitaModel, id, 'Visita');
    exigirActiva(visita, 'reprogramar');
    if (visita.fecha === data.fecha && visita.hora === data.hora) {
      throw HttpError.badRequest('La nueva fecha y hora son iguales a las actuales', [{ campo: 'fecha', mensaje: 'Elija otra franja' }]);
    }
    lanzarSiHayProblemas(
      await evaluarFranja({
        inmuebleId: String(visita.inmuebleId),
        clienteId: String(visita.clienteId),
        fecha: data.fecha,
        hora: data.hora,
        excluirVisitaId: id,
      }),
    );
    visita.historialCambios.push({
      fecha: new Date(),
      accion: 'reprogramada',
      detalle: `De ${visita.fecha} ${visita.hora} a ${data.fecha} ${data.hora}${data.motivo ? ` · Motivo: ${data.motivo}` : ''}`,
      anterior: { fecha: visita.fecha, hora: visita.hora, estado: visita.estado },
    });
    visita.set({ fecha: data.fecha, hora: data.hora, estado: 'reprogramada' });
    await visita.save();
    return visitasService.obtener(id);
  },

  async cancelar(id: string, motivo = '') {
    const visita = await obtenerOFallar(VisitaModel, id, 'Visita');
    exigirActiva(visita, 'cancelar');
    visita.historialCambios.push({
      fecha: new Date(),
      accion: 'cancelada',
      detalle: motivo ? `Cancelada · Motivo: ${motivo}` : 'Cancelada',
      anterior: { fecha: visita.fecha, hora: visita.hora, estado: visita.estado },
    });
    visita.set({ estado: 'cancelada', motivoCancelacion: motivo });
    await visita.save();
    return visitasService.obtener(id);
  },

  /** Cierra una visita (realizada con impresión / cancelada) o actualiza la impresión de una ya realizada. */
  async cambiarEstado(id: string, data: EstadoVisitaBody) {
    if (data.estado === 'cancelada') return visitasService.cancelar(id, data.comentario ?? '');

    const visita = await obtenerOFallar(VisitaModel, id, 'Visita');
    if (visita.estado === 'cancelada') {
      throw HttpError.conflict('Una visita cancelada no puede marcarse como realizada', { estado: visita.estado }, 'INVALID_STATE');
    }
    const yaRealizada = visita.estado === 'realizada';
    // Solo se cierra como realizada una visita cuyo momento (fecha + hora, hora de Ecuador) ya llegó.
    const ahora = ahoraEcuador();
    if (!yaRealizada && `${visita.fecha} ${visita.hora}` > `${ahora.fecha} ${ahora.hora}`) {
      throw HttpError.conflict(
        `La visita es el ${visita.fecha} a las ${visita.hora}: solo puede marcarse como realizada a partir de esa fecha y hora`,
        { fecha: visita.fecha, hora: visita.hora, ahora },
        'INVALID_STATE',
      );
    }
    visita.historialCambios.push({
      fecha: new Date(),
      accion: yaRealizada ? 'actualizada' : 'realizada',
      detalle: yaRealizada ? 'Impresión del cliente actualizada' : 'Visita realizada',
      anterior: { estado: visita.estado },
    });
    visita.set({
      estado: 'realizada',
      ...(data.comentario !== undefined ? { comentario: data.comentario } : {}),
      ...(data.calificacion !== undefined ? { calificacion: data.calificacion } : {}),
    });
    await visita.save();
    return visitasService.obtener(id);
  },

  async eliminar(id: string) {
    const visita = await obtenerOFallar(VisitaModel, id, 'Visita');
    await visita.deleteOne();
    return { _id: visita._id };
  },
};

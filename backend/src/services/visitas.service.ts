import type { FilterQuery } from 'mongoose';
import { ClienteModel } from '../models/cliente.model.js';
import { ESTADOS_SIN_VISITAS, ESTADOS_VISITA_ACTIVOS, type EstadoVisita } from '../models/constants.js';
import { InmuebleModel } from '../models/inmueble.model.js';
import { VisitaModel, type IVisita, type VisitaDoc } from '../models/visita.model.js';
import type {
  CrearVisitaBody,
  DisponibilidadQuery,
  EstadoVisitaBody,
  ReprogramarVisitaBody,
  VisitaQuery,
} from '../schemas/visita.schema.js';
import { HttpError, type ErrorCode } from '../utils/http-error.js';
import { validarFranja } from '../utils/tiempo.js';
import { obtenerOFallar } from './helpers.js';

interface Problema {
  status: number;
  code: ErrorCode;
  campo: string;
  mensaje: string;
  conflicto?: { visitaId: unknown; fecha: string; hora: string; estado: EstadoVisita };
}

const esActiva = (estado: EstadoVisita): boolean => (ESTADOS_VISITA_ACTIVOS as readonly string[]).includes(estado);

/**
 * Evalúa TODAS las reglas de agenda (4 y 5) y devuelve la lista de problemas.
 * La usa tanto el endpoint de disponibilidad (consulta previa del frontend)
 * como crear/reprogramar (validación definitiva en el backend).
 */
async function evaluarFranja(p: DisponibilidadQuery): Promise<Problema[]> {
  const problemas: Problema[] = [];

  const errorFranja = validarFranja(p.fecha, p.hora);
  if (errorFranja) problemas.push({ status: 400, code: 'VALIDATION_ERROR', campo: 'fecha', mensaje: errorFranja });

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

  async disponibilidad(q: DisponibilidadQuery) {
    const problemas = await evaluarFranja(q);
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

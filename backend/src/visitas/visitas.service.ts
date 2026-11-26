import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { Model } from 'mongoose';
import { Cliente } from '../clientes/cliente.schema.js';
import { ESTADOS_SIN_VISITAS, ESTADOS_VISITA_ACTIVOS, HORARIO, type EstadoVisita } from '../common/dominio.js';
import { conflicto, errorHttp, noEncontrado, solicitudInvalida, type CodigoError } from '../common/errores.js';
import { obtenerOFallar } from '../common/mongo.js';
import { construirOrden, paginar } from '../common/paginacion.js';
import { ahoraEcuador, franjasDelHorario, sumarDias, validarFranja } from '../common/utils/tiempo.js';
import { Inmueble } from '../inmuebles/schemas/inmueble.schema.js';
import type {
  CrearVisitaDto,
  DisponibilidadQueryDto,
  EstadoVisitaDto,
  ReprogramarVisitaDto,
  VisitasQueryDto,
} from './dto/visita.dto.js';
import { Visita, type VisitaDoc } from './visita.schema.js';

interface Problema {
  status: number;
  code: CodigoError;
  campo: string;
  mensaje: string;
  conflicto?: { visitaId: unknown; fecha: string; hora: string; estado: EstadoVisita };
}

type FranjaQuery = DisponibilidadQueryDto & { hora: string };
export type EstadoFranja = 'libre' | 'ocupada' | 'cliente' | 'actual' | 'pasada' | 'fuera';

const ORDEN_PERMITIDO = { fecha: ['fecha', 'hora'], estado: 'estado', createdAt: 'createdAt', updatedAt: 'updatedAt' };
const esActiva = (estado: EstadoVisita): boolean => (ESTADOS_VISITA_ACTIVOS as readonly string[]).includes(estado);

@Injectable()
export class VisitasService {
  constructor(
    @InjectModel(Visita.name) private readonly visitas: Model<Visita>,
    @InjectModel(Inmueble.name) private readonly inmuebles: Model<Inmueble>,
    @InjectModel(Cliente.name) private readonly clientes: Model<Cliente>,
  ) {}

  listar(q: VisitasQueryDto) {
    if (q.desde && q.hasta && q.desde > q.hasta) {
      throw solicitudInvalida('Los datos enviados no son válidos', [{ campo: 'hasta', mensaje: '"desde" debe ser anterior o igual a "hasta"' }]);
    }
    const f: Record<string, unknown> = {};
    if (q.inmuebleId) f.inmuebleId = q.inmuebleId;
    if (q.clienteId) f.clienteId = q.clienteId;
    if (q.estado?.length) f.estado = { $in: q.estado };
    if (q.desde || q.hasta) f.fecha = { ...(q.desde ? { $gte: q.desde } : {}), ...(q.hasta ? { $lte: q.hasta } : {}) };
    return paginar(this.visitas, f, q, { orden: construirOrden(q.sort, ORDEN_PERMITIDO, { fecha: 1, hora: 1 }) });
  }

  async obtener(id: string) {
    const visita = await this.visitas.findById(id).populate([
      { path: 'inmueble', select: 'referencia tipo direccion ciudad zona estado imagenPrincipal' },
      { path: 'cliente', select: 'nombres apellidos cedula telefono email' },
    ]);
    if (!visita) throw noEncontrado('Visita no encontrada', { id });
    return visita;
  }

  /** Con `hora`: una franja (¿se puede guardar?). Sin `hora`: el día completo para el selector de franjas. */
  async disponibilidad(q: DisponibilidadQueryDto) {
    if (!q.hora) return this.franjasDelDia(q);
    const problemas = await this.evaluarFranja({ ...q, hora: q.hora });
    return {
      disponible: problemas.length === 0,
      motivos: problemas.map(({ code, campo, mensaje, conflicto: c }) => ({ code, campo, mensaje, ...(c ? { conflicto: c } : {}) })),
    };
  }

  async crear(datos: CrearVisitaDto) {
    this.lanzarSiHayProblemas(await this.evaluarFranja(datos));
    // El índice único parcial cubre la condición de carrera (dos peticiones simultáneas → E11000 → 409).
    const visita = await this.visitas.create({
      ...datos,
      comentario: datos.comentario ?? '',
      estado: 'programada',
      historialCambios: [{ accion: 'creada', detalle: `Visita programada para el ${datos.fecha} a las ${datos.hora}` }],
    });
    return this.obtener(String(visita._id));
  }

  async reprogramar(id: string, datos: ReprogramarVisitaDto) {
    const visita = await obtenerOFallar(this.visitas, id, 'Visita');
    this.exigirActiva(visita, 'reprogramar');
    if (visita.fecha === datos.fecha && visita.hora === datos.hora) {
      throw solicitudInvalida('La nueva fecha y hora son iguales a las actuales', [{ campo: 'fecha', mensaje: 'Elija otra franja' }]);
    }
    this.lanzarSiHayProblemas(
      await this.evaluarFranja({
        inmuebleId: String(visita.inmuebleId),
        clienteId: String(visita.clienteId),
        fecha: datos.fecha,
        hora: datos.hora,
        excluirVisitaId: id,
      }),
    );
    const motivo = datos.motivo ?? '';
    visita.historialCambios.push({
      fecha: new Date(),
      accion: 'reprogramada',
      detalle: `De ${visita.fecha} ${visita.hora} a ${datos.fecha} ${datos.hora}${motivo ? ` · Motivo: ${motivo}` : ''}`,
      anterior: { fecha: visita.fecha, hora: visita.hora, estado: visita.estado },
    });
    visita.set({ fecha: datos.fecha, hora: datos.hora, estado: 'reprogramada' });
    await visita.save();
    return this.obtener(id);
  }

  async cancelar(id: string, motivo = '') {
    const visita = await obtenerOFallar(this.visitas, id, 'Visita');
    this.exigirActiva(visita, 'cancelar');
    visita.historialCambios.push({
      fecha: new Date(),
      accion: 'cancelada',
      detalle: motivo ? `Cancelada · Motivo: ${motivo}` : 'Cancelada',
      anterior: { fecha: visita.fecha, hora: visita.hora, estado: visita.estado },
    });
    visita.set({ estado: 'cancelada', motivoCancelacion: motivo });
    await visita.save();
    return this.obtener(id);
  }

  /** Cierra una visita (realizada con impresión / cancelada) o actualiza la impresión de una ya realizada. */
  async cambiarEstado(id: string, datos: EstadoVisitaDto) {
    if (datos.estado === 'cancelada') return this.cancelar(id, datos.comentario ?? '');

    const visita = await obtenerOFallar(this.visitas, id, 'Visita');
    if (visita.estado === 'cancelada') {
      throw conflicto('Una visita cancelada no puede marcarse como realizada', { estado: visita.estado }, 'INVALID_STATE');
    }
    const yaRealizada = visita.estado === 'realizada';
    // Sólo se cierra como realizada una visita cuyo momento (fecha + hora, hora de Ecuador) ya llegó.
    const ahora = ahoraEcuador();
    if (!yaRealizada && `${visita.fecha} ${visita.hora}` > `${ahora.fecha} ${ahora.hora}`) {
      throw conflicto(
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
      ...(datos.comentario !== undefined ? { comentario: datos.comentario } : {}),
      ...(datos.calificacion !== undefined ? { calificacion: datos.calificacion } : {}),
    });
    await visita.save();
    return this.obtener(id);
  }

  async eliminar(id: string) {
    const visita = await obtenerOFallar(this.visitas, id, 'Visita');
    await visita.deleteOne();
    return { _id: visita._id };
  }

  // ───────────────────────────── Reglas de agenda ─────────────────────────────

  /** Regla 4 (referencias): cliente e inmueble existen y el inmueble admite visitas. */
  private async problemasDeReferencias(p: Pick<DisponibilidadQueryDto, 'inmuebleId' | 'clienteId'>): Promise<Problema[]> {
    const problemas: Problema[] = [];
    const [inmueble, cliente] = await Promise.all([
      this.inmuebles.findById(p.inmuebleId).select('referencia estado').lean(),
      p.clienteId ? this.clientes.findById(p.clienteId).select('nombres apellidos').lean() : Promise.resolve(undefined),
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
   * Evalúa TODAS las reglas de agenda (4 y 5) para UNA franja. La usan el endpoint de
   * disponibilidad (consulta previa del frontend) y crear/reprogramar (validación definitiva).
   */
  private async evaluarFranja(p: FranjaQuery): Promise<Problema[]> {
    const problemas: Problema[] = [];
    const errorFranja = validarFranja(p.fecha, p.hora);
    if (errorFranja) problemas.push({ status: 400, code: 'VALIDATION_ERROR', campo: 'fecha', mensaje: errorFranja });
    problemas.push(...(await this.problemasDeReferencias(p)));

    const excluir = p.excluirVisitaId ? { _id: { $ne: p.excluirVisitaId } } : {};
    const activa = { estado: { $in: ESTADOS_VISITA_ACTIVOS } };
    const [choqueInmueble, choqueCliente] = await Promise.all([
      this.visitas.findOne({ inmuebleId: p.inmuebleId, fecha: p.fecha, hora: p.hora, ...activa, ...excluir }).lean(),
      p.clienteId ? this.visitas.findOne({ clienteId: p.clienteId, fecha: p.fecha, hora: p.hora, ...activa, ...excluir }).lean() : null,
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

  /**
   * Estado de las 20 franjas de un día (08:00–17:30) para un inmueble (y cliente):
   * `ocupada` (regla 5), `cliente` (el cliente ya tiene otra visita), `actual` (la propia al reprogramar),
   * `pasada` / `fuera` (regla 4). `motivos` recoge problemas que afectan al día entero.
   */
  private async franjasDelDia(q: DisponibilidadQueryDto) {
    const ahora = ahoraEcuador();
    const motivos = (await this.problemasDeReferencias(q)).map(({ code, campo, mensaje }) => ({ code, campo, mensaje }));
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
      this.visitas.find({ inmuebleId: q.inmuebleId, fecha: q.fecha, ...activa, ...excluir }).select('hora estado').lean(),
      q.clienteId ? this.visitas.find({ clienteId: q.clienteId, fecha: q.fecha, ...activa, ...excluir }).select('hora estado').lean() : [],
      q.excluirVisitaId ? this.visitas.findById(q.excluirVisitaId).select('fecha hora').lean() : null,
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
  private lanzarSiHayProblemas(problemas: Problema[]): void {
    if (!problemas.length) return;
    const principal = [...problemas].sort((a, b) => a.status - b.status)[0];
    throw errorHttp(
      principal.status,
      principal.code,
      principal.mensaje,
      problemas.map(({ campo, mensaje, conflicto: c }) => ({ campo, mensaje, ...(c ? { conflicto: c } : {}) })),
    );
  }

  private exigirActiva(visita: VisitaDoc, accion: string): void {
    if (!esActiva(visita.estado)) {
      throw conflicto(`No se puede ${accion} una visita en estado "${visita.estado}"`, { estado: visita.estado }, 'INVALID_STATE');
    }
  }
}

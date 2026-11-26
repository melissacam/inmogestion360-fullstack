import { Injectable } from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import { Types, type ClientSession, type Connection, type Model, type PipelineStage } from 'mongoose';
import { ESTADOS_SIN_VISITAS, ESTADOS_VISITA_ACTIVOS, type Modalidad } from '../common/dominio.js';
import { conflicto, noEncontrado, solicitudInvalida } from '../common/errores.js';
import { asegurarUnico, obtenerOFallar } from '../common/mongo.js';
import { Pagina, construirOrden } from '../common/paginacion.js';
import { contiene, escaparRegex, igualSinMayusculas } from '../common/utils/texto.js';
import { Oficina } from '../oficinas/oficina.schema.js';
import { Propietario } from '../propietarios/propietario.schema.js';
import { Visita } from '../visitas/visita.schema.js';
import type { InmuebleBodyDto } from './dto/inmueble.dto.js';
import type { InmueblesQueryDto } from './dto/inmuebles-query.dto.js';
import { Inmueble, type InmuebleDoc } from './schemas/inmueble.schema.js';
import { MODELO_POR_TIPO } from './schemas/subtipos.schema.js';

const POPULATE_RELACIONES = ['propietario', 'oficinaResponsable', 'oficinaLlaves'];

const ORDEN_PERMITIDO = {
  referencia: 'referencia',
  precioVenta: 'precio.venta',
  precioAlquiler: 'precio.alquilerMensual',
  superficie: 'superficie',
  ciudad: 'ciudad',
  estado: 'estado',
  tipo: 'tipo',
  createdAt: 'createdAt',
  updatedAt: 'updatedAt',
};

/**
 * Semántica del filtro de modalidad (decisión aprobada en la Fase 1): "venta" significa
 * "se puede comprar", por eso incluye los inmuebles en modalidad "ambas" (igual con alquiler).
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

/** Filtro de Mongo (apto para `$match`: los ids se convierten a ObjectId). */
export function filtroInmuebles(q: Partial<InmueblesQueryDto>): Record<string, unknown> {
  const and: Record<string, unknown>[] = [];
  if (q.ciudad) and.push({ ciudad: igualSinMayusculas(q.ciudad) });
  if (q.canton) and.push({ canton: igualSinMayusculas(q.canton) });
  if (q.zona) and.push({ zona: new RegExp(escaparRegex(q.zona), 'i') });
  if (q.tipo?.length) and.push({ tipo: { $in: q.tipo } });
  if (q.modalidad?.length) and.push({ modalidad: { $in: modalidadesCompatibles(q.modalidad) } });
  if (q.estado?.length) and.push({ estado: { $in: q.estado } });
  if (q.propietarioId) and.push({ propietarioId: new Types.ObjectId(q.propietarioId) });
  if (q.oficinaId) and.push({ oficinaResponsableId: new Types.ObjectId(q.oficinaId) });

  const precio = rango(q.precioMin, q.precioMax);
  if (precio) {
    if (q.operacion === 'venta') and.push({ 'precio.venta': precio });
    else if (q.operacion === 'alquiler') and.push({ 'precio.alquilerMensual': precio });
    else and.push({ $or: [{ 'precio.venta': precio }, { 'precio.alquilerMensual': precio }] });
  }
  const sup = rango(q.supMin, q.supMax);
  if (sup) and.push({ superficie: sup });
  if (q.habitacionesMin != null) and.push({ habitaciones: { $gte: q.habitacionesMin } });
  if (q.equipamiento?.length) and.push({ equipamiento: { $all: q.equipamiento } });

  if (q.q) {
    const re = contiene(q.q);
    and.push({ $or: ['referencia', 'direccion', 'ciudad', 'canton', 'zona', 'descripcion'].map((campo) => ({ [campo]: re })) });
  }
  return and.length ? { $and: and } : {};
}

@Injectable()
export class InmueblesService {
  constructor(
    @InjectModel(Inmueble.name) private readonly inmuebles: Model<Inmueble>,
    @InjectModel(Propietario.name) private readonly propietarios: Model<Propietario>,
    @InjectModel(Oficina.name) private readonly oficinas: Model<Oficina>,
    @InjectModel(Visita.name) private readonly visitas: Model<Visita>,
    @InjectConnection() private readonly conexion: Connection,
  ) {}

  /**
   * Listado paginado del servidor con filtros y orden. Al ordenar por un precio, los inmuebles
   * sin ese precio van al final en ambos sentidos (decisión A.3.2 de la Fase 1).
   */
  async listar(q: InmueblesQueryDto): Promise<Pagina<unknown>> {
    const orden = construirOrden(q.sort, ORDEN_PERMITIDO, { referencia: 1 });
    const auxiliares: Record<string, unknown> = {};
    const ordenFinal: Record<string, 1 | -1> = {};
    for (const [campo, dir] of Object.entries(orden)) {
      if (campo === 'precio.venta' || campo === 'precio.alquilerMensual') {
        const aux = campo === 'precio.venta' ? '_sinVenta' : '_sinAlquiler';
        auxiliares[aux] = { $cond: [{ $eq: [{ $ifNull: [`$${campo}`, null] }, null] }, 1, 0] };
        ordenFinal[aux] = 1;
      }
      ordenFinal[campo] = dir as 1 | -1;
    }
    const pipeline: PipelineStage[] = [{ $match: filtroInmuebles(q) }];
    if (Object.keys(auxiliares).length) pipeline.push({ $addFields: auxiliares });
    pipeline.push(
      { $sort: ordenFinal },
      {
        $facet: {
          data: [
            { $skip: (q.page - 1) * q.limit },
            { $limit: q.limit },
            ...(Object.keys(auxiliares).length ? [{ $project: Object.fromEntries(Object.keys(auxiliares).map((k) => [k, 0])) }] : []),
          ],
          total: [{ $count: 'n' }],
        },
      },
    );
    const [r] = await this.inmuebles.aggregate<{ data: unknown[]; total: { n: number }[] }>(pipeline);
    return new Pagina(r.data, r.total[0]?.n ?? 0, q.page, q.limit);
  }

  async obtener(id: string) {
    const inmueble = await this.inmuebles.findById(id).populate(POPULATE_RELACIONES);
    if (!inmueble) throw noEncontrado('Inmueble no encontrado', { id });
    return inmueble;
  }

  async referenciaDisponible(referencia: string, excluirId?: string) {
    const filtro: Record<string, unknown> = { referencia: referencia.trim().toUpperCase() };
    if (excluirId) filtro._id = { $ne: excluirId };
    return { referencia: filtro.referencia, disponible: !(await this.inmuebles.exists(filtro)) };
  }

  /** Modelo de la subclase (discriminator) para crear con sus validaciones propias. */
  private modeloDe(tipo: InmuebleBodyDto['tipo']): Model<Inmueble> {
    const modelo = this.inmuebles.discriminators?.[MODELO_POR_TIPO[tipo]];
    if (!modelo) throw new Error(`Discriminator no registrado para el tipo ${tipo}`);
    return modelo as Model<Inmueble>;
  }

  async crear(datos: InmuebleBodyDto) {
    await asegurarUnico(this.inmuebles, 'referencia', datos.referencia, 'la referencia');
    await this.validarRelaciones(datos);
    const doc = await this.modeloDe(datos.tipo).create({ ...datos, oficinaLlavesId: datos.oficinaLlavesId ?? null });
    return this.obtener(String(doc._id));
  }

  async actualizar(id: string, datos: InmuebleBodyDto) {
    const actual = await obtenerOFallar(this.inmuebles, id, 'Inmueble');
    // Decisión A.1.3: el tipo es inmutable (otro tipo = otro inmueble).
    if (actual.tipo !== datos.tipo) {
      throw solicitudInvalida(
        `El tipo de un inmueble no puede cambiarse (actual: ${actual.tipo}). Cree uno nuevo.`,
        [{ campo: 'tipo', mensaje: 'El tipo no puede cambiarse' }],
        'INVALID_STATE',
      );
    }
    await asegurarUnico(this.inmuebles, 'referencia', datos.referencia, 'la referencia', id);
    await this.validarRelaciones(datos);

    // Coherencia con la regla 4: un inmueble que pasa a vendido/mantenimiento no puede conservar visitas activas.
    const estado = datos.estado ?? actual.estado;
    if (estado !== actual.estado && ESTADOS_SIN_VISITAS.includes(estado)) {
      const activas = await this.visitasActivas(id);
      if (activas.length) {
        throw conflicto(
          `No se puede marcar como "${estado}": tiene ${activas.length} visita(s) activa(s). Cancélelas o márquelas como realizadas primero.`,
          { total: activas.length, visitas: activas },
          'INTEGRITY',
        );
      }
    }

    actual.set({ ...datos, estado, oficinaLlavesId: datos.oficinaLlavesId ?? null });
    await actual.save();
    return this.obtener(id);
  }

  /**
   * Reglas 6 y 7. No se elimina con visitas activas (409). Si sólo tiene visitas históricas,
   * éstas SE CONSERVAN marcadas `inmuebleEliminado` con una copia mínima del inmueble.
   * Todo ocurre en una transacción.
   */
  async eliminar(id: string) {
    const inmueble = await obtenerOFallar(this.inmuebles, id, 'Inmueble');
    const contratos = await this.inmuebles.db.collection('contratos').countDocuments({ inmuebleId: inmueble._id });
    if (contratos > 0) {
      throw conflicto(`No se puede eliminar ${inmueble.referencia}: tiene ${contratos} contrato(s) de arrendamiento`, { contratos }, 'INTEGRITY');
    }
    let historicas = 0;
    await this.conexion.transaction(async (session) => {
      const activas = await this.visitasActivas(id, session);
      if (activas.length) {
        throw conflicto(
          `No se puede eliminar ${inmueble.referencia}: tiene ${activas.length} visita(s) activa(s) (${activas
            .map((v) => `${v.fecha} ${v.hora}`)
            .join(', ')}). Cancélelas o reprográmelas primero.`,
          { total: activas.length, visitas: activas },
          'INTEGRITY',
        );
      }
      const r = await this.visitas.updateMany(
        { inmuebleId: inmueble._id },
        {
          $set: {
            inmuebleEliminado: true,
            inmuebleSnapshot: { referencia: inmueble.referencia, tipo: inmueble.tipo, direccion: inmueble.direccion, ciudad: inmueble.ciudad },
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
      await this.inmuebles.deleteOne({ _id: inmueble._id }, { session });
    });
    return { _id: inmueble._id, referencia: inmueble.referencia, visitasHistoricasConservadas: historicas };
  }

  /** Datos completos para la ficha imprimible (RF-09). */
  async ficha(id: string) {
    const inmueble = await this.obtener(id);
    const visitas = await this.visitas
      .find({ inmuebleId: id })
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
  }

  /** Las relaciones del body deben existir (no se confía en el frontend). */
  private async validarRelaciones(datos: InmuebleBodyDto): Promise<void> {
    const [propietario, responsable, llaves] = await Promise.all([
      this.propietarios.exists({ _id: datos.propietarioId }),
      this.oficinas.exists({ _id: datos.oficinaResponsableId }),
      datos.oficinaLlavesId ? this.oficinas.exists({ _id: datos.oficinaLlavesId }) : Promise.resolve(true),
    ]);
    const faltantes = [
      !propietario && { campo: 'propietarioId', mensaje: 'El propietario indicado no existe' },
      !responsable && { campo: 'oficinaResponsableId', mensaje: 'La oficina responsable indicada no existe' },
      !llaves && { campo: 'oficinaLlavesId', mensaje: 'La oficina de custodia de llaves indicada no existe' },
    ].filter(Boolean);
    if (faltantes.length) throw solicitudInvalida('Alguna relación del inmueble no existe', faltantes, 'REFERENCE_NOT_FOUND');
  }

  private visitasActivas(inmuebleId: string, session?: ClientSession) {
    return this.visitas
      .find({ inmuebleId, estado: { $in: ESTADOS_VISITA_ACTIVOS } })
      .select('fecha hora estado clienteId')
      .sort({ fecha: 1, hora: 1 })
      .session(session ?? null)
      .lean();
  }
}

export type { InmuebleDoc };

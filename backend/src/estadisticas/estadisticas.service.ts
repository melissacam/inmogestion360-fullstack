import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { Model } from 'mongoose';
import { ESTADOS_VISITA_ACTIVOS } from '../common/dominio.js';
import { ahoraEcuador } from '../common/utils/tiempo.js';
import { Inmueble } from '../inmuebles/schemas/inmueble.schema.js';
import { Oficina } from '../oficinas/oficina.schema.js';
import { Visita } from '../visitas/visita.schema.js';

interface Grupo {
  _id: string;
  total: number;
  disponibles?: number;
}

const si = (cond: unknown) => ({ $sum: { $cond: [cond, 1, 0] } });
const disponible = { $eq: ['$estado', 'disponible'] };

/**
 * Estadísticas de la Fase 1 (respaldo y validación del dashboard del frontend), con las mismas definiciones:
 * - enVenta: disponible y modalidad venta|ambas
 * - enAlquiler: disponible y modalidad alquiler|ambas
 * - proximas: visitas activas con fecha/hora >= ahora (hora de Ecuador)
 */
@Injectable()
export class EstadisticasService {
  constructor(
    @InjectModel(Inmueble.name) private readonly inmuebles: Model<Inmueble>,
    @InjectModel(Visita.name) private readonly visitas: Model<Visita>,
    @InjectModel(Oficina.name) private readonly oficinas: Model<Oficina>,
  ) {}

  async obtener() {
    const ahora = ahoraEcuador();

    const [inm] = await this.inmuebles.aggregate<{
      totales: { total: number; disponibles: number; enVenta: number; enAlquiler: number; superficieTotal: number }[];
      porCiudad: Grupo[];
      porTipo: Grupo[];
      porEstado: Grupo[];
      porModalidad: Grupo[];
      porOficina: { _id: unknown; inmuebles: number; disponibles: number }[];
      llaves: { _id: unknown; total: number }[];
    }>([
      {
        $facet: {
          totales: [
            {
              $group: {
                _id: null,
                total: { $sum: 1 },
                disponibles: si(disponible),
                enVenta: si({ $and: [disponible, { $in: ['$modalidad', ['venta', 'ambas']] }] }),
                enAlquiler: si({ $and: [disponible, { $in: ['$modalidad', ['alquiler', 'ambas']] }] }),
                superficieTotal: { $sum: '$superficie' },
              },
            },
          ],
          porCiudad: [{ $group: { _id: '$ciudad', total: { $sum: 1 }, disponibles: si(disponible) } }, { $sort: { total: -1, _id: 1 } }],
          porTipo: [{ $group: { _id: '$tipo', total: { $sum: 1 } } }, { $sort: { total: -1, _id: 1 } }],
          porEstado: [{ $group: { _id: '$estado', total: { $sum: 1 } } }, { $sort: { total: -1, _id: 1 } }],
          porModalidad: [{ $group: { _id: '$modalidad', total: { $sum: 1 } } }, { $sort: { total: -1, _id: 1 } }],
          porOficina: [{ $group: { _id: '$oficinaResponsableId', inmuebles: { $sum: 1 }, disponibles: si(disponible) } }],
          llaves: [{ $group: { _id: { $ifNull: ['$oficinaLlavesId', '$oficinaResponsableId'] }, total: { $sum: 1 } } }],
        },
      },
    ]);

    const [vis] = await this.visitas.aggregate<{
      total: { n: number }[];
      porEstado: Grupo[];
      proximas: { n: number }[];
      porOficina: { _id: unknown; visitas: number; activas: number }[];
    }>([
      {
        $facet: {
          total: [{ $count: 'n' }],
          porEstado: [{ $group: { _id: '$estado', total: { $sum: 1 } } }, { $sort: { total: -1, _id: 1 } }],
          proximas: [
            {
              $match: {
                estado: { $in: ESTADOS_VISITA_ACTIVOS },
                $or: [{ fecha: { $gt: ahora.fecha } }, { fecha: ahora.fecha, hora: { $gte: ahora.hora } }],
              },
            },
            { $count: 'n' },
          ],
          porOficina: [
            {
              $lookup: {
                from: 'inmuebles',
                localField: 'inmuebleId',
                foreignField: '_id',
                as: 'inm',
                pipeline: [{ $project: { oficinaResponsableId: 1 } }],
              },
            },
            { $unwind: '$inm' },
            { $group: { _id: '$inm.oficinaResponsableId', visitas: { $sum: 1 }, activas: si({ $in: ['$estado', [...ESTADOS_VISITA_ACTIVOS]] }) } },
          ],
        },
      },
    ]);

    const oficinas = await this.oficinas.find().select('codigo nombre ciudad').sort({ codigo: 1 }).lean();
    const porId = <T extends { _id: unknown }>(arr: T[]) => new Map(arr.map((x) => [String(x._id), x]));
    const inmOf = porId(inm.porOficina);
    const llavesOf = porId(inm.llaves);
    const visOf = porId(vis.porOficina);

    const conteo = (arr: Grupo[]) => arr.map(({ _id, ...resto }) => ({ clave: _id, ...resto }));
    const t = inm.totales[0] ?? { total: 0, disponibles: 0, enVenta: 0, enAlquiler: 0, superficieTotal: 0 };

    return {
      generadoEn: new Date().toISOString(),
      inmuebles: {
        total: t.total,
        disponibles: t.disponibles,
        enVenta: t.enVenta,
        enAlquiler: t.enAlquiler,
        superficieTotal: t.superficieTotal,
        porCiudad: conteo(inm.porCiudad),
        porTipo: conteo(inm.porTipo),
        porEstado: conteo(inm.porEstado),
        porModalidad: conteo(inm.porModalidad),
      },
      visitas: {
        total: vis.total[0]?.n ?? 0,
        proximas: vis.proximas[0]?.n ?? 0,
        porEstado: conteo(vis.porEstado),
      },
      porOficina: oficinas.map((o) => {
        const id = String(o._id);
        return {
          oficinaId: o._id,
          codigo: o.codigo,
          nombre: o.nombre,
          ciudad: o.ciudad,
          inmuebles: inmOf.get(id)?.inmuebles ?? 0,
          disponibles: inmOf.get(id)?.disponibles ?? 0,
          llavesCustodiadas: llavesOf.get(id)?.total ?? 0,
          visitas: visOf.get(id)?.visitas ?? 0,
          visitasActivas: visOf.get(id)?.activas ?? 0,
        };
      }),
    };
  }
}

import { Injectable } from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import type { Connection, Model } from 'mongoose';
import { conflicto, solicitudInvalida } from '../common/errores.js';
import { asegurarUnico, obtenerOFallar } from '../common/mongo.js';
import { construirOrden, paginar } from '../common/paginacion.js';
import { busquedaLibre, igualSinMayusculas } from '../common/utils/texto.js';
import { Inmueble } from '../inmuebles/schemas/inmueble.schema.js';
import type { ActualizarOficinaDto, CrearOficinaDto, OficinasQueryDto } from './dto/oficina.dto.js';
import { Oficina } from './oficina.schema.js';

const ORDEN_PERMITIDO = { codigo: 'codigo', nombre: 'nombre', ciudad: 'ciudad', responsable: 'responsable', createdAt: 'createdAt' };

@Injectable()
export class OficinasService {
  constructor(
    @InjectModel(Oficina.name) private readonly oficinas: Model<Oficina>,
    @InjectModel(Inmueble.name) private readonly inmuebles: Model<Inmueble>,
    @InjectConnection() private readonly conexion: Connection,
  ) {}

  listar(q: OficinasQueryDto) {
    const and: Record<string, unknown>[] = [];
    if (q.ciudad) and.push({ ciudad: igualSinMayusculas(q.ciudad) });
    const texto = busquedaLibre(q.q, ['codigo', 'nombre', 'ciudad', 'canton', 'responsable', 'email']);
    if (texto) and.push(texto);
    return paginar(this.oficinas, and.length ? { $and: and } : {}, q, {
      orden: construirOrden(q.sort, ORDEN_PERMITIDO, { codigo: 1 }),
    });
  }

  obtener(id: string) {
    return obtenerOFallar(this.oficinas, id, 'Oficina');
  }

  async crear(datos: CrearOficinaDto) {
    await asegurarUnico(this.oficinas, 'codigo', datos.codigo, 'el código');
    return this.oficinas.create(datos);
  }

  async actualizar(id: string, datos: ActualizarOficinaDto) {
    const oficina = await obtenerOFallar(this.oficinas, id, 'Oficina');
    await asegurarUnico(this.oficinas, 'codigo', datos.codigo, 'el código', id);
    oficina.set(datos);
    return oficina.save();
  }

  /** Regla 6: no se elimina una oficina responsable o custodia de llaves de algún inmueble. */
  async eliminar(id: string) {
    const oficina = await obtenerOFallar(this.oficinas, id, 'Oficina');
    const asociados = await this.inmuebles
      .find({ $or: [{ oficinaResponsableId: id }, { oficinaLlavesId: id }] })
      .select('referencia oficinaResponsableId oficinaLlavesId')
      .sort({ referencia: 1 })
      .lean();

    if (asociados.length > 0) {
      const inmuebles = asociados.map((i) => ({
        _id: i._id,
        referencia: i.referencia,
        relacion: [
          String(i.oficinaResponsableId) === id ? 'responsable' : null,
          String(i.oficinaLlavesId) === id ? 'llaves' : null,
        ].filter(Boolean),
      }));
      throw conflicto(
        `No se puede eliminar la oficina ${oficina.codigo}: tiene ${asociados.length} inmueble(s) asociado(s) (${inmuebles
          .map((i) => i.referencia)
          .join(', ')}). Reasígnelos antes de eliminarla.`,
        { total: asociados.length, inmuebles },
        'INTEGRITY',
      );
    }
    await oficina.deleteOne();
    return { _id: oficina._id, codigo: oficina.codigo };
  }

  /** Facilita la regla 6: mueve los inmuebles de una oficina a otra (en una transacción). */
  async reasignar(id: string, nuevaOficinaId: string, relacion: 'responsable' | 'llaves' | 'ambas' = 'ambas') {
    if (id === nuevaOficinaId) throw solicitudInvalida('La oficina de destino debe ser distinta de la de origen');
    const [origen, destino] = await Promise.all([
      obtenerOFallar(this.oficinas, id, 'Oficina de origen'),
      this.oficinas.findById(nuevaOficinaId),
    ]);
    if (!destino) throw solicitudInvalida('La oficina de destino no existe', { nuevaOficinaId }, 'REFERENCE_NOT_FOUND');

    let responsable = 0;
    let llaves = 0;
    await this.conexion.transaction(async (session) => {
      if (relacion !== 'llaves') {
        responsable = (await this.inmuebles.updateMany({ oficinaResponsableId: id }, { oficinaResponsableId: destino._id }, { session }))
          .modifiedCount;
      }
      if (relacion !== 'responsable') {
        llaves = (await this.inmuebles.updateMany({ oficinaLlavesId: id }, { oficinaLlavesId: destino._id }, { session })).modifiedCount;
      }
    });
    return { origen: origen.codigo, destino: destino.codigo, responsableReasignados: responsable, llavesReasignadas: llaves };
  }
}

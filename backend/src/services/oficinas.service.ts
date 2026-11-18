import { InmuebleModel } from '../models/inmueble.model.js';
import { OficinaModel } from '../models/oficina.model.js';
import type { OficinaBody } from '../schemas/oficina.schema.js';
import { HttpError } from '../utils/http-error.js';
import { asegurarUnico, obtenerOFallar } from './helpers.js';

export const oficinasService = {
  listar() {
    return OficinaModel.find().sort({ codigo: 1 }).lean();
  },

  obtener(id: string) {
    return obtenerOFallar(OficinaModel, id, 'Oficina');
  },

  async crear(data: OficinaBody) {
    await asegurarUnico(OficinaModel, 'codigo', data.codigo, 'el código');
    return OficinaModel.create(data);
  },

  async actualizar(id: string, data: OficinaBody) {
    const oficina = await obtenerOFallar(OficinaModel, id, 'Oficina');
    await asegurarUnico(OficinaModel, 'codigo', data.codigo, 'el código', id);
    oficina.set(data);
    return oficina.save();
  },

  /** Regla 6: no se elimina una oficina responsable o custodia de llaves de algún inmueble. */
  async eliminar(id: string) {
    const oficina = await obtenerOFallar(OficinaModel, id, 'Oficina');
    const asociados = await InmuebleModel.find({ $or: [{ oficinaResponsableId: id }, { oficinaLlavesId: id }] })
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
      throw HttpError.conflict(
        `No se puede eliminar la oficina ${oficina.codigo}: tiene ${asociados.length} inmueble(s) asociado(s) (${inmuebles
          .map((i) => i.referencia)
          .join(', ')}). Reasígnelos antes de eliminarla.`,
        { total: asociados.length, inmuebles },
        'INTEGRITY',
      );
    }
    await oficina.deleteOne();
    return { _id: oficina._id, codigo: oficina.codigo };
  },

  /** Facilita la regla 6: mueve todos los inmuebles de una oficina a otra antes de borrarla. */
  async reasignar(id: string, nuevaOficinaId: string, relacion: 'responsable' | 'llaves' | 'ambas') {
    if (id === nuevaOficinaId) throw HttpError.badRequest('La oficina de destino debe ser distinta de la de origen');
    const [origen, destino] = await Promise.all([
      obtenerOFallar(OficinaModel, id, 'Oficina de origen'),
      OficinaModel.findById(nuevaOficinaId),
    ]);
    if (!destino) throw new HttpError(400, 'REFERENCE_NOT_FOUND', 'La oficina de destino no existe', { nuevaOficinaId });

    let responsable = 0;
    let llaves = 0;
    if (relacion !== 'llaves') {
      responsable = (await InmuebleModel.updateMany({ oficinaResponsableId: id }, { oficinaResponsableId: destino._id })).modifiedCount;
    }
    if (relacion !== 'responsable') {
      llaves = (await InmuebleModel.updateMany({ oficinaLlavesId: id }, { oficinaLlavesId: destino._id })).modifiedCount;
    }
    return { origen: origen.codigo, destino: destino.codigo, responsableReasignados: responsable, llavesReasignadas: llaves };
  },
};

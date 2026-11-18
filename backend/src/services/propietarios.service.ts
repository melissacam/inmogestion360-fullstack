import { InmuebleModel } from '../models/inmueble.model.js';
import { PropietarioModel } from '../models/propietario.model.js';
import type { PropietarioBody } from '../schemas/persona.schema.js';
import { HttpError } from '../utils/http-error.js';
import { asegurarUnico, obtenerOFallar } from './helpers.js';

export const propietariosService = {
  listar() {
    return PropietarioModel.find().sort({ apellidos: 1, nombres: 1 }).lean();
  },

  obtener(id: string) {
    return obtenerOFallar(PropietarioModel, id, 'Propietario');
  },

  async crear(data: PropietarioBody) {
    await asegurarUnico(PropietarioModel, 'cedula', data.cedula, 'la cédula');
    return PropietarioModel.create(data);
  },

  async actualizar(id: string, data: PropietarioBody) {
    const propietario = await obtenerOFallar(PropietarioModel, id, 'Propietario');
    await asegurarUnico(PropietarioModel, 'cedula', data.cedula, 'la cédula', id);
    propietario.set(data);
    return propietario.save();
  },

  /** Regla 6: no se elimina un propietario con inmuebles. */
  async eliminar(id: string) {
    const propietario = await obtenerOFallar(PropietarioModel, id, 'Propietario');
    const inmuebles = await InmuebleModel.find({ propietarioId: id }).select('referencia').sort({ referencia: 1 }).lean();
    if (inmuebles.length > 0) {
      throw HttpError.conflict(
        `No se puede eliminar a ${propietario.nombres} ${propietario.apellidos}: tiene ${inmuebles.length} inmueble(s) asociado(s) (${inmuebles
          .map((i) => i.referencia)
          .join(', ')}). Reasígnelos a otro propietario antes de eliminarlo.`,
        { total: inmuebles.length, inmuebles: inmuebles.map((i) => ({ _id: i._id, referencia: i.referencia })) },
        'INTEGRITY',
      );
    }
    await propietario.deleteOne();
    return { _id: propietario._id, cedula: propietario.cedula };
  },

  async reasignar(id: string, nuevoPropietarioId: string) {
    if (id === nuevoPropietarioId) throw HttpError.badRequest('El propietario de destino debe ser distinto del de origen');
    await obtenerOFallar(PropietarioModel, id, 'Propietario de origen');
    const destino = await PropietarioModel.findById(nuevoPropietarioId);
    if (!destino) throw new HttpError(400, 'REFERENCE_NOT_FOUND', 'El propietario de destino no existe', { nuevoPropietarioId });
    const r = await InmuebleModel.updateMany({ propietarioId: id }, { propietarioId: destino._id });
    return { reasignados: r.modifiedCount, destino: { _id: destino._id, nombres: destino.nombres, apellidos: destino.apellidos } };
  },
};

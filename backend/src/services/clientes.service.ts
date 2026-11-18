import { ClienteModel } from '../models/cliente.model.js';
import { VisitaModel } from '../models/visita.model.js';
import type { ClienteBody } from '../schemas/persona.schema.js';
import { HttpError } from '../utils/http-error.js';
import { asegurarUnico, obtenerOFallar } from './helpers.js';

export const clientesService = {
  listar() {
    return ClienteModel.find().sort({ apellidos: 1, nombres: 1 }).lean();
  },

  obtener(id: string) {
    return obtenerOFallar(ClienteModel, id, 'Cliente');
  },

  async crear(data: ClienteBody) {
    await asegurarUnico(ClienteModel, 'cedula', data.cedula, 'la cédula');
    return ClienteModel.create(data);
  },

  async actualizar(id: string, data: ClienteBody) {
    const cliente = await obtenerOFallar(ClienteModel, id, 'Cliente');
    await asegurarUnico(ClienteModel, 'cedula', data.cedula, 'la cédula', id);
    cliente.set(data);
    return cliente.save();
  },

  /** Regla 6: no se elimina un cliente con visitas (se perdería su historial). */
  async eliminar(id: string) {
    const cliente = await obtenerOFallar(ClienteModel, id, 'Cliente');
    const porEstado = await VisitaModel.aggregate<{ _id: string; n: number }>([
      { $match: { clienteId: cliente._id } },
      { $group: { _id: '$estado', n: { $sum: 1 } } },
    ]);
    const total = porEstado.reduce((s, e) => s + e.n, 0);
    if (total > 0) {
      const resumen = porEstado.map((e) => `${e.n} ${e._id}`).join(', ');
      throw HttpError.conflict(
        `No se puede eliminar a ${cliente.nombres} ${cliente.apellidos}: tiene ${total} visita(s) registrada(s) (${resumen}).`,
        { total, porEstado: Object.fromEntries(porEstado.map((e) => [e._id, e.n])) },
        'INTEGRITY',
      );
    }
    await cliente.deleteOne();
    return { _id: cliente._id, cedula: cliente.cedula };
  },
};

import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { Model } from 'mongoose';
import { conflicto } from '../common/errores.js';
import { asegurarUnico, obtenerOFallar } from '../common/mongo.js';
import { construirOrden, paginar } from '../common/paginacion.js';
import { busquedaLibre } from '../common/utils/texto.js';
import { Visita } from '../visitas/visita.schema.js';
import { Cliente } from './cliente.schema.js';
import type { ActualizarClienteDto, ClientesQueryDto, CrearClienteDto } from './dto/cliente.dto.js';

const ORDEN_PERMITIDO = {
  apellidos: ['apellidos', 'nombres'],
  nombres: 'nombres',
  cedula: 'cedula',
  email: 'email',
  createdAt: 'createdAt',
};

@Injectable()
export class ClientesService {
  constructor(
    @InjectModel(Cliente.name) private readonly clientes: Model<Cliente>,
    @InjectModel(Visita.name) private readonly visitas: Model<Visita>,
  ) {}

  listar(q: ClientesQueryDto) {
    const texto = busquedaLibre(q.q, ['cedula', 'nombres', 'apellidos', 'email', 'telefono']);
    return paginar(this.clientes, texto ?? {}, q, {
      orden: construirOrden(q.sort, ORDEN_PERMITIDO, { apellidos: 1, nombres: 1 }),
    });
  }

  obtener(id: string) {
    return obtenerOFallar(this.clientes, id, 'Cliente');
  }

  async crear(datos: CrearClienteDto) {
    await asegurarUnico(this.clientes, 'cedula', datos.cedula, 'la cédula');
    return this.clientes.create({ ...datos, preferencias: datos.preferencias ?? null });
  }

  async actualizar(id: string, datos: ActualizarClienteDto) {
    const cliente = await obtenerOFallar(this.clientes, id, 'Cliente');
    await asegurarUnico(this.clientes, 'cedula', datos.cedula, 'la cédula', id);
    cliente.set({ ...datos, preferencias: datos.preferencias ?? null });
    return cliente.save();
  }

  /** Regla 6: no se elimina un cliente con visitas (se perdería su historial). */
  async eliminar(id: string) {
    const cliente = await obtenerOFallar(this.clientes, id, 'Cliente');
    const porEstado = await this.visitas.aggregate<{ _id: string; n: number }>([
      { $match: { clienteId: cliente._id } },
      { $group: { _id: '$estado', n: { $sum: 1 } } },
    ]);
    const total = porEstado.reduce((s, e) => s + e.n, 0);
    if (total > 0) {
      const resumen = porEstado.map((e) => `${e.n} ${e._id}`).join(', ');
      throw conflicto(
        `No se puede eliminar a ${cliente.nombres} ${cliente.apellidos}: tiene ${total} visita(s) registrada(s) (${resumen}).`,
        { total, porEstado: Object.fromEntries(porEstado.map((e) => [e._id, e.n])) },
        'INTEGRITY',
      );
    }
    await cliente.deleteOne();
    return { _id: cliente._id, cedula: cliente.cedula };
  }
}

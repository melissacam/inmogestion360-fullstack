import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { Model } from 'mongoose';
import { conflicto, solicitudInvalida } from '../common/errores.js';
import { asegurarUnico, obtenerOFallar } from '../common/mongo.js';
import { construirOrden, paginar } from '../common/paginacion.js';
import { busquedaLibre } from '../common/utils/texto.js';
import { Inmueble } from '../inmuebles/schemas/inmueble.schema.js';
import type { ActualizarPropietarioDto, CrearPropietarioDto, PropietariosQueryDto } from './dto/propietario.dto.js';
import { Propietario } from './propietario.schema.js';

const ORDEN_PERMITIDO = {
  apellidos: ['apellidos', 'nombres'],
  nombres: 'nombres',
  cedula: 'cedula',
  email: 'email',
  createdAt: 'createdAt',
};

@Injectable()
export class PropietariosService {
  constructor(
    @InjectModel(Propietario.name) private readonly propietarios: Model<Propietario>,
    @InjectModel(Inmueble.name) private readonly inmuebles: Model<Inmueble>,
  ) {}

  listar(q: PropietariosQueryDto) {
    const texto = busquedaLibre(q.q, ['cedula', 'nombres', 'apellidos', 'email', 'telefono']);
    return paginar(this.propietarios, texto ?? {}, q, {
      orden: construirOrden(q.sort, ORDEN_PERMITIDO, { apellidos: 1, nombres: 1 }),
    });
  }

  obtener(id: string) {
    return obtenerOFallar(this.propietarios, id, 'Propietario');
  }

  async crear(datos: CrearPropietarioDto) {
    await asegurarUnico(this.propietarios, 'cedula', datos.cedula, 'la cédula');
    return this.propietarios.create(datos);
  }

  async actualizar(id: string, datos: ActualizarPropietarioDto) {
    const propietario = await obtenerOFallar(this.propietarios, id, 'Propietario');
    await asegurarUnico(this.propietarios, 'cedula', datos.cedula, 'la cédula', id);
    propietario.set(datos);
    return propietario.save();
  }

  /** Regla 6: no se elimina un propietario con inmuebles. */
  async eliminar(id: string) {
    const propietario = await obtenerOFallar(this.propietarios, id, 'Propietario');
    const inmuebles = await this.inmuebles.find({ propietarioId: id }).select('referencia').sort({ referencia: 1 }).lean();
    if (inmuebles.length > 0) {
      throw conflicto(
        `No se puede eliminar a ${propietario.nombres} ${propietario.apellidos}: tiene ${inmuebles.length} inmueble(s) asociado(s) (${inmuebles
          .map((i) => i.referencia)
          .join(', ')}). Reasígnelos a otro propietario antes de eliminarlo.`,
        { total: inmuebles.length, inmuebles: inmuebles.map((i) => ({ _id: i._id, referencia: i.referencia })) },
        'INTEGRITY',
      );
    }
    await propietario.deleteOne();
    return { _id: propietario._id, cedula: propietario.cedula };
  }

  async reasignar(id: string, nuevoPropietarioId: string) {
    if (id === nuevoPropietarioId) throw solicitudInvalida('El propietario de destino debe ser distinto del de origen');
    await obtenerOFallar(this.propietarios, id, 'Propietario de origen');
    const destino = await this.propietarios.findById(nuevoPropietarioId);
    if (!destino) throw solicitudInvalida('El propietario de destino no existe', { nuevoPropietarioId }, 'REFERENCE_NOT_FOUND');
    const r = await this.inmuebles.updateMany({ propietarioId: id }, { propietarioId: destino._id });
    return { reasignados: r.modifiedCount, destino: { _id: destino._id, nombres: destino.nombres, apellidos: destino.apellidos } };
  }
}

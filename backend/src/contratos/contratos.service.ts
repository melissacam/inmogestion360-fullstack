import { Injectable } from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import { Types, type ClientSession, type Connection, type Model } from 'mongoose';
import { asegurarAccesoArrendatario, filtroPorArrendatario } from '../auth/alcance.js';
import type { UsuarioAutenticado } from '../auth/roles.js';
import { Arrendatario } from '../arrendatarios/arrendatario.schema.js';
import { conflicto, solicitudInvalida } from '../common/errores.js';
import { obtenerOFallar } from '../common/mongo.js';
import { construirOrden, paginar } from '../common/paginacion.js';
import { hoyEcuador } from '../common/utils/tiempo.js';
import { Garantia } from '../garantias/garantia.schema.js';
import { Inmueble } from '../inmuebles/schemas/inmueble.schema.js';
import { Oficina } from '../oficinas/oficina.schema.js';
import { calcularCuotas } from '../pagos/cuotas.js';
import { Pago } from '../pagos/pago.schema.js';
import { Contrato, type ContratoDoc } from './contrato.schema.js';
import type { ActualizarContratoDto, CerrarContratoDto, ContratosQueryDto, CrearContratoDto, RenovarContratoDto } from './dto/contrato.dto.js';

const ORDEN = { codigo: 'codigo', fechaInicio: 'fechaInicio', fechaFin: 'fechaFin', canonMensual: 'canonMensual', estado: 'estado', createdAt: 'createdAt' };
const POPULATE = [
  { path: 'inmueble', select: 'referencia tipo direccion ciudad estado' },
  { path: 'arrendatario', select: 'identificacion nombres apellidos telefono email' },
  { path: 'propietario', select: 'cedula nombres apellidos' },
  { path: 'oficina', select: 'codigo nombre ciudad' },
];

@Injectable()
export class ContratosService {
  constructor(
    @InjectConnection() private readonly conexion: Connection,
    @InjectModel(Contrato.name) private readonly contratos: Model<Contrato>,
    @InjectModel(Inmueble.name) private readonly inmuebles: Model<Inmueble>,
    @InjectModel(Arrendatario.name) private readonly arrendatarios: Model<Arrendatario>,
    @InjectModel(Oficina.name) private readonly oficinas: Model<Oficina>,
    @InjectModel(Pago.name) private readonly pagos: Model<Pago>,
    @InjectModel(Garantia.name) private readonly garantias: Model<Garantia>,
  ) {}

  listar(q: ContratosQueryDto, usuario: UsuarioAutenticado) {
    const filtro: Record<string, unknown> = { ...filtroPorArrendatario(usuario) };
    if (q.estado?.length) filtro.estado = { $in: q.estado };
    if (q.inmuebleId) filtro.inmuebleId = new Types.ObjectId(q.inmuebleId);
    if (q.arrendatarioId && usuario.rol !== 'arrendatario') filtro.arrendatarioId = new Types.ObjectId(q.arrendatarioId);
    if (q.oficinaId) filtro.oficinaId = new Types.ObjectId(q.oficinaId);
    if (q.venceAntesDe) filtro.fechaFin = { $lte: q.venceAntesDe };
    if (q.q) filtro.codigo = { $regex: q.q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' };
    return paginar(this.contratos, filtro, q, { orden: construirOrden(q.sort, ORDEN, { createdAt: -1 }), populate: POPULATE });
  }

  async obtener(id: string, usuario: UsuarioAutenticado) {
    const c = await this.contratos.findById(id).populate(POPULATE);
    if (!c) return obtenerOFallar(this.contratos, id, 'Contrato');
    asegurarAccesoArrendatario(usuario, c.arrendatarioId);
    return c;
  }

  // ─────────────── Validaciones ───────────────

  private validarFechasYCanon(d: { fechaInicio: string; fechaFin: string; canonMensual: number }) {
    const errores = [];
    if (d.fechaFin <= d.fechaInicio) errores.push({ campo: 'fechaFin', mensaje: 'La fecha de fin debe ser posterior a la fecha de inicio' });
    if (!(d.canonMensual > 0)) errores.push({ campo: 'canonMensual', mensaje: 'El canon mensual debe ser mayor que 0' });
    if (errores.length) throw solicitudInvalida('Los datos enviados no son válidos', errores);
  }

  /** 409 si hay un contrato ACTIVO del mismo inmueble cuyas fechas se cruzan. */
  private async asegurarSinSolapamiento(inmuebleId: Types.ObjectId | string, inicio: string, fin: string, excluir: unknown[] = [], session?: ClientSession) {
    const otro = await this.contratos
      .findOne({
        inmuebleId: new Types.ObjectId(String(inmuebleId)),
        estado: 'activo',
        _id: { $nin: excluir.map((x) => new Types.ObjectId(String(x))) },
        fechaInicio: { $lte: fin },
        fechaFin: { $gte: inicio },
      })
      .session(session ?? null);
    if (otro) {
      throw conflicto(
        `El inmueble ya tiene el contrato activo ${otro.codigo} del ${otro.fechaInicio} al ${otro.fechaFin}, que se superpone con las fechas indicadas`,
        { contrato: otro.codigo, fechaInicio: otro.fechaInicio, fechaFin: otro.fechaFin },
        'SCHEDULE_CONFLICT',
      );
    }
  }

  /** Resuelve inmueble, arrendatario y oficina; deriva el propietario del inmueble. */
  private async resolverRelaciones(d: CrearContratoDto) {
    const [inmueble, arrendatario] = await Promise.all([this.inmuebles.findById(d.inmuebleId), this.arrendatarios.findById(d.arrendatarioId)]);
    const errores = [];
    if (!inmueble) errores.push({ campo: 'inmuebleId', mensaje: 'El inmueble indicado no existe' });
    if (!arrendatario) errores.push({ campo: 'arrendatarioId', mensaje: 'El arrendatario indicado no existe' });
    const oficinaId = d.oficinaId ?? (inmueble ? String(inmueble.oficinaResponsableId) : null);
    if (d.oficinaId && !(await this.oficinas.exists({ _id: d.oficinaId }))) errores.push({ campo: 'oficinaId', mensaje: 'La oficina indicada no existe' });
    if (errores.length) throw solicitudInvalida('Referencia inexistente', errores, 'REFERENCE_NOT_FOUND');
    if (inmueble!.modalidad === 'venta') throw conflicto(`El inmueble ${inmueble!.referencia} sólo está en venta, no admite alquiler`, undefined, 'INVALID_STATE');
    if (arrendatario!.estado !== 'activo') throw conflicto('El arrendatario está inactivo', undefined, 'INVALID_STATE');
    return { inmueble: inmueble!, propietarioId: inmueble!.propietarioId, oficinaId: new Types.ObjectId(oficinaId!) };
  }

  private async siguienteCodigo(session?: ClientSession) {
    const anio = hoyEcuador().slice(0, 4);
    const ultimo = await this.contratos
      .findOne({ codigo: { $regex: `^CTR-${anio}-` } })
      .sort({ codigo: -1 })
      .select('codigo')
      .session(session ?? null);
    const n = ultimo ? Number(ultimo.codigo.slice(-4)) + 1 : 1;
    return `CTR-${anio}-${String(n).padStart(4, '0')}`;
  }

  // ─────────────── CRUD ───────────────

  async crear(d: CrearContratoDto) {
    this.validarFechasYCanon(d);
    const { inmueble, propietarioId, oficinaId } = await this.resolverRelaciones(d);
    await this.asegurarSinSolapamiento(inmueble._id, d.fechaInicio, d.fechaFin);
    return this.contratos.create({
      ...d,
      propietarioId,
      oficinaId,
      codigo: await this.siguienteCodigo(),
      condiciones: d.condiciones ?? '',
      observaciones: d.observaciones ?? '',
      estado: 'pendiente',
    });
  }

  async actualizar(id: string, d: ActualizarContratoDto) {
    const c = await obtenerOFallar(this.contratos, id, 'Contrato');
    if (c.estado !== 'pendiente') throw conflicto(`Sólo se edita un contrato pendiente (este está ${c.estado})`, undefined, 'INVALID_STATE');
    this.validarFechasYCanon(d);
    const { inmueble, propietarioId, oficinaId } = await this.resolverRelaciones(d);
    await this.asegurarSinSolapamiento(inmueble._id, d.fechaInicio, d.fechaFin, [c._id]);
    c.set({ condiciones: '', observaciones: '', ...d, propietarioId, oficinaId });
    return c.save();
  }

  /** No se borra un contrato con pagos (sólo se cancela). */
  async eliminar(id: string) {
    const c = await obtenerOFallar(this.contratos, id, 'Contrato');
    const pagos = await this.pagos.countDocuments({ contratoId: c._id });
    if (pagos > 0) throw conflicto(`No se puede eliminar el contrato ${c.codigo}: tiene ${pagos} pago(s) registrado(s). Cancélelo en su lugar.`, { pagos }, 'INTEGRITY');
    if (c.estado === 'activo') throw conflicto('No se puede eliminar un contrato activo: finalícelo o cancélelo', undefined, 'INVALID_STATE');
    await c.deleteOne();
    return { _id: c._id, codigo: c.codigo };
  }

  // ─────────────── Acciones (en transacción) ───────────────

  /** Genera cuotas y garantía del contrato y marca el inmueble como alquilado. */
  private async abrir(c: ContratoDoc, session: ClientSession, garantiaRecibida = c.garantia) {
    const inmueble = await this.inmuebles.findById(c.inmuebleId).session(session);
    if (!inmueble) throw solicitudInvalida('El inmueble del contrato ya no existe', undefined, 'REFERENCE_NOT_FOUND');
    if (['vendido', 'mantenimiento'].includes(inmueble.estado)) {
      throw conflicto(`El inmueble ${inmueble.referencia} está ${inmueble.estado}: no se puede activar el contrato`, undefined, 'INVALID_STATE');
    }
    await this.asegurarSinSolapamiento(c.inmuebleId, c.fechaInicio, c.fechaFin, [c._id], session);
    c.estado = 'activo';
    c.fechaActivacion = new Date();
    await c.save({ session });
    const base = { contratoId: c._id, arrendatarioId: c.arrendatarioId, inmuebleId: c.inmuebleId, oficinaId: c.oficinaId };
    await this.pagos.insertMany(
      calcularCuotas(c.fechaInicio, c.fechaFin, c.diaVencimiento, c.canonMensual).map((q) => ({ ...base, ...q })),
      { session },
    );
    await this.garantias.create(
      [
        {
          contratoId: c._id,
          arrendatarioId: c.arrendatarioId,
          oficinaId: c.oficinaId,
          montoRecibido: garantiaRecibida,
          saldo: garantiaRecibida,
          movimientos: garantiaRecibida > 0 ? [{ tipo: 'recepcion', monto: garantiaRecibida, fecha: hoyEcuador(), justificacion: 'Garantía recibida al activar el contrato' }] : [],
        },
      ],
      { session },
    );
    inmueble.estado = 'alquilado';
    await inmueble.save({ session });
  }

  /** Cierra el contrato: borra cuotas futuras sin abonos y libera el inmueble. */
  private async cerrar(c: ContratoDoc, estado: 'finalizado' | 'cancelado', motivo: string, session: ClientSession) {
    const estabaActivo = c.estado === 'activo';
    c.estado = estado;
    c.fechaCierre = new Date();
    c.motivoCierre = motivo;
    await c.save({ session });
    if (!estabaActivo) return;
    await this.pagos.deleteMany({ contratoId: c._id, pagado: 0, fechaVencimiento: { $gt: hoyEcuador() } }, { session });
    const otroActivo = await this.contratos.exists({ inmuebleId: c.inmuebleId, estado: 'activo', _id: { $ne: c._id } }).session(session);
    if (!otroActivo) await this.inmuebles.updateOne({ _id: c.inmuebleId, estado: 'alquilado' }, { estado: 'disponible' }, { session });
  }

  private async conEstado(id: string, permitidos: string[], accion: string, session: ClientSession) {
    const c = await this.contratos.findById(id).session(session);
    if (!c) await obtenerOFallar(this.contratos, id, 'Contrato');
    if (!permitidos.includes(c!.estado)) {
      throw conflicto(`No se puede ${accion} el contrato ${c!.codigo}: está ${c!.estado}`, { estado: c!.estado }, 'INVALID_STATE');
    }
    return c!;
  }

  async activar(id: string) {
    await this.conexion.transaction(async (session) => {
      const c = await this.conEstado(id, ['pendiente'], 'activar', session);
      await this.abrir(c, session);
    });
    return this.contratos.findById(id).populate(POPULATE);
  }

  async finalizar(id: string, d: CerrarContratoDto) {
    await this.conexion.transaction(async (session) => {
      const c = await this.conEstado(id, ['activo'], 'finalizar', session);
      await this.cerrar(c, 'finalizado', d.motivo ?? 'Fin del contrato', session);
    });
    return this.contratos.findById(id).populate(POPULATE);
  }

  async cancelar(id: string, d: CerrarContratoDto) {
    await this.conexion.transaction(async (session) => {
      const c = await this.conEstado(id, ['pendiente', 'activo'], 'cancelar', session);
      await this.cerrar(c, 'cancelado', d.motivo ?? 'Cancelado', session);
    });
    return this.contratos.findById(id).populate(POPULATE);
  }

  /** Renovar = crear un contrato nuevo enlazado (ya activo) y finalizar el anterior. La garantía pendiente se traslada. */
  async renovar(id: string, d: RenovarContratoDto) {
    this.validarFechasYCanon(d);
    let nuevoId: Types.ObjectId | undefined;
    await this.conexion.transaction(async (session) => {
      const anterior = await this.conEstado(id, ['activo'], 'renovar', session);
      if (d.fechaInicio <= anterior.fechaInicio) {
        throw solicitudInvalida('Los datos enviados no son válidos', [{ campo: 'fechaInicio', mensaje: 'La renovación debe iniciar después del inicio del contrato anterior' }]);
      }
      const codigo = await this.siguienteCodigo(session);
      await this.cerrar(anterior, 'finalizado', `Renovado por ${codigo}`, session);
      const garantia = await this.garantias.findOne({ contratoId: anterior._id }).session(session);
      const trasladada = garantia?.saldo ?? 0;
      if (garantia && trasladada > 0) {
        garantia.movimientos.push({ tipo: 'devolucion', monto: trasladada, fecha: hoyEcuador(), justificacion: `Trasladada al contrato ${codigo}` } as never);
        garantia.totalDevuelto += trasladada;
        garantia.saldo = 0;
        await garantia.save({ session });
      }
      const [nuevo] = await this.contratos.create(
        [
          {
            codigo,
            inmuebleId: anterior.inmuebleId,
            propietarioId: anterior.propietarioId,
            arrendatarioId: anterior.arrendatarioId,
            oficinaId: anterior.oficinaId,
            fechaInicio: d.fechaInicio,
            fechaFin: d.fechaFin,
            canonMensual: d.canonMensual,
            garantia: trasladada,
            diaVencimiento: anterior.diaVencimiento,
            condiciones: anterior.condiciones,
            observaciones: d.observaciones ?? `Renovación de ${anterior.codigo}`,
            contratoAnteriorId: anterior._id,
          },
        ],
        { session },
      );
      await this.abrir(nuevo, session, trasladada);
      nuevoId = nuevo._id;
    });
    return this.contratos.findById(nuevoId).populate(POPULATE);
  }
}

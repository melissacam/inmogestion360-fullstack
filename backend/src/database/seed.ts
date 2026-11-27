/**
 * `npm run seed`: idempotente. Vacía las colecciones, sincroniza índices e inserta los datos de demostración
 * en la base de `MONGODB_URI` (inmogestion360_fs). Cada registro se valida con los MISMOS DTO
 * (class-validator) que usa la API, así la semilla también cumple las reglas de negocio.
 */
import { Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { getConnectionToken, getModelToken } from '@nestjs/mongoose';
import { Types, type Connection, type Model } from 'mongoose';
import { InfraestructuraModules } from '../app.module.js';
import { Arrendatario } from '../arrendatarios/arrendatario.schema.js';
import { CrearArrendatarioDto } from '../arrendatarios/dto/arrendatario.dto.js';
import { Cliente } from '../clientes/cliente.schema.js';
import { Contrato } from '../contratos/contrato.schema.js';
import { Garantia } from '../garantias/garantia.schema.js';
import { Imagen } from '../imagenes/imagen.schema.js';
import { calcularCuotas, estadoPorMonto } from '../pagos/cuotas.js';
import { Pago } from '../pagos/pago.schema.js';
import { CrearClienteDto } from '../clientes/dto/cliente.dto.js';
import { ahoraEcuador, sumarDias, validarFranja } from '../common/utils/tiempo.js';
import { validarDto } from '../common/validacion/errores-validacion.js';
import { uriEnmascarada } from '../config/entorno.js';
import { validarInmueble } from '../inmuebles/inmueble-body.pipe.js';
import { Inmueble } from '../inmuebles/schemas/inmueble.schema.js';
import { MODELO_POR_TIPO } from '../inmuebles/schemas/subtipos.schema.js';
import { CrearOficinaDto } from '../oficinas/dto/oficina.dto.js';
import { Oficina } from '../oficinas/oficina.schema.js';
import { CrearPropietarioDto } from '../propietarios/dto/propietario.dto.js';
import { Propietario } from '../propietarios/propietario.schema.js';
import { CrearUsuarioDto } from '../usuarios/dto/usuario.dto.js';
import { Usuario } from '../usuarios/usuario.schema.js';
import { UsuariosService } from '../usuarios/usuarios.service.js';
import { Visita, type CambioVisita } from '../visitas/visita.schema.js';
import * as datos from './seed-data.js';

const DIA_MS = 86_400_000;

/** Variable de .env con la contraseña de cada rol (el valor nunca se imprime). */
const VARIABLE_PASSWORD = { admin: 'SEED_PASSWORD_ADMIN', agente: 'SEED_PASSWORD_AGENTE', arrendatario: 'SEED_PASSWORD_ARRENDATARIO' } as const;
const haceDias = (n: number) => new Date(Date.now() - n * DIA_MS);

@Module({ imports: [...InfraestructuraModules] })
class SemillaModule {}

/** Muestra el error de validación de un registro de la semilla de forma legible. */
async function validar<T extends object>(etiqueta: string, fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (e) {
    const r = (e as { getResponse?: () => unknown }).getResponse?.();
    throw new Error(`Registro semilla inválido (${etiqueta}): ${JSON.stringify(r ?? String(e))}`);
  }
}

async function main(): Promise<void> {
  const app = await NestFactory.createApplicationContext(SemillaModule, { logger: ['error', 'warn'] });
  try {
    const conexion = app.get<Connection>(getConnectionToken());
    console.log(`[seed] Conectado a ${uriEnmascarada(process.env.MONGODB_URI ?? '')} · base: ${conexion.name}`);
    const modelo = <T>(nombre: string) => app.get<Model<T>>(getModelToken(nombre));
    const Oficinas = modelo<Oficina>(Oficina.name);
    const Propietarios = modelo<Propietario>(Propietario.name);
    const Clientes = modelo<Cliente>(Cliente.name);
    const Inmuebles = modelo<Inmueble>(Inmueble.name);
    const Visitas = modelo<Visita>(Visita.name);
    const Usuarios = modelo<Usuario>(Usuario.name);
    const Arrendatarios = modelo<Arrendatario>(Arrendatario.name);
    const Contratos = modelo<Contrato>(Contrato.name);
    const Pagos = modelo<Pago>(Pago.name);
    const Garantias = modelo<Garantia>(Garantia.name);
    const Imagenes = modelo<Imagen>(Imagen.name);
    const todos: Model<never>[] = [Usuarios, Garantias, Pagos, Contratos, Arrendatarios, Imagenes, Visitas, Inmuebles, Clientes, Propietarios, Oficinas] as unknown as Model<never>[];

    // Usuarios: contraseñas desde .env validadas con la política de la API (antes de borrar nada)
    const usuariosValidados = [];
    for (const u of datos.usuarios) {
      const variable = VARIABLE_PASSWORD[u.rol];
      const password = process.env[variable];
      if (!password) throw new Error(`Falta ${variable} en backend/.env (contraseña de los usuarios con rol ${u.rol})`);
      const dto = await validar(`usuario ${u.email} (revise ${variable} en backend/.env)`, () =>
        validarDto(CrearUsuarioDto, { email: u.email, nombres: u.nombres, rol: u.rol, password }),
      );
      usuariosValidados.push({ u, dto });
    }

    console.log('[seed] Limpiando colecciones…');
    for (const m of todos) await m.deleteMany({});
    console.log('[seed] Sincronizando índices…');
    for (const m of todos) await m.syncIndexes();

    // Oficinas
    const oficinas = await Oficinas.insertMany(
      await Promise.all(datos.oficinas.map((o) => validar(`oficina ${o.codigo}`, () => validarDto(CrearOficinaDto, o)))),
    );
    const oficinaId = new Map(oficinas.map((o) => [o.codigo, String(o._id)]));

    // Propietarios y clientes (insertMany conserva el orden)
    const propietarios = await Propietarios.insertMany(
      await Promise.all(datos.propietarios.map(({ clave, ...p }) => validar(`propietario ${clave}`, () => validarDto(CrearPropietarioDto, p)))),
    );
    const propietarioId = new Map<string, string>(datos.propietarios.map((p, i) => [p.clave, String(propietarios[i]._id)]));

    const clientes = await Clientes.insertMany(
      await Promise.all(datos.clientes.map(({ clave, ...c }) => validar(`cliente ${clave}`, () => validarDto(CrearClienteDto, c)))),
    );
    const clienteId = new Map<string, string>(datos.clientes.map((c, i) => [c.clave, String(clientes[i]._id)]));

    // Inmuebles: cada uno con su subclase (discriminator)
    const inmuebleId = new Map<string, string>();
    for (const item of datos.inmuebles) {
      const body = await validar(`inmueble ${item.data.referencia}`, () =>
        validarInmueble({
          ...item.data,
          propietarioId: propietarioId.get(item.prop),
          oficinaResponsableId: oficinaId.get(item.resp),
          oficinaLlavesId: item.llaves ? oficinaId.get(item.llaves) : null,
        }),
      );
      const subclase = Inmuebles.discriminators?.[MODELO_POR_TIPO[body.tipo]];
      if (!subclase) throw new Error(`Discriminator no registrado: ${body.tipo}`);
      const doc = await subclase.create(body);
      inmuebleId.set(body.referencia, String(doc._id));
    }

    // Visitas con historial coherente
    const hoy = ahoraEcuador().fecha;
    const docsVisitas = datos.visitas.map((v, i) => {
      const fecha = sumarDias(hoy, v.dia);
      const activa = v.estado === 'programada' || v.estado === 'reprogramada';
      // Las activas futuras deben respetar la regla 4; las de días pasados son "pendientes de cierre".
      if (activa && v.dia >= 0) {
        const err = validarFranja(fecha, v.hora);
        if (err) throw new Error(`Visita semilla #${i + 1} inválida (${fecha} ${v.hora}): ${err}`);
      }
      const creadaHace = Math.max(v.dia < 0 ? -v.dia + 5 : 3, 1);
      const historial: Partial<CambioVisita>[] = [
        {
          fecha: haceDias(creadaHace),
          accion: 'creada',
          detalle: `Visita programada para el ${v.desde ? sumarDias(hoy, v.desde.dia) : fecha} a las ${v.desde?.hora ?? v.hora}`,
        },
      ];
      if (v.estado === 'reprogramada' && v.desde) {
        const original = sumarDias(hoy, v.desde.dia);
        historial.push({
          fecha: haceDias(1),
          accion: 'reprogramada',
          detalle: `De ${original} ${v.desde.hora} a ${fecha} ${v.hora} · Motivo: ${v.motivo ?? ''}`,
          anterior: { fecha: original, hora: v.desde.hora, estado: 'programada' },
        });
      }
      if (v.estado === 'realizada') {
        historial.push({ fecha: haceDias(-v.dia), accion: 'realizada', detalle: 'Visita realizada', anterior: { estado: 'programada' } });
      }
      if (v.estado === 'cancelada') {
        historial.push({
          fecha: haceDias(Math.max(-v.dia + 1, 1)),
          accion: 'cancelada',
          detalle: `Cancelada · Motivo: ${v.motivo ?? ''}`,
          anterior: { fecha, hora: v.hora, estado: 'programada' },
        });
      }
      return {
        inmuebleId: inmuebleId.get(v.inm),
        clienteId: clienteId.get(v.cli),
        fecha,
        hora: v.hora,
        estado: v.estado,
        comentario: v.comentario ?? '',
        calificacion: v.calificacion ?? null,
        motivoCancelacion: v.estado === 'cancelada' ? (v.motivo ?? '') : '',
        historialCambios: historial,
      };
    });
    await Visitas.create(docsVisitas);

    // Arrendatarios (validados con el DTO de la API)
    const arrendatarios = await Arrendatarios.insertMany(
      await Promise.all(datos.arrendatarios.map(({ clave, ...a }) => validar(`arrendatario ${clave}`, () => validarDto(CrearArrendatarioDto, a)))),
    );
    const arrendatarioId = new Map<string, string>(datos.arrendatarios.map((a, i) => [a.clave, String(arrendatarios[i]._id)]));

    // Contratos con sus cuotas (pagos), abonos y garantías, coherentes con el estado de cada contrato
    const resumen = await sembrarContratos({ Contratos, Pagos, Garantias, Inmuebles }, inmuebleId, arrendatarioId, hoy);

    // Usuarios (bcrypt). 'oficina' es el código de la oficina del agente; 'arrendatario', la clave de su ficha.
    for (const { u, dto } of usuariosValidados) {
      const { password, ...resto } = dto;
      const oficina = 'oficina' in u ? oficinaId.get(u.oficina) : undefined;
      const arrendatario = 'arrendatario' in u ? arrendatarioId.get(u.arrendatario) : undefined;
      if (u.rol === 'agente' && !oficina) throw new Error(`El agente ${u.email} necesita una oficina existente`);
      await Usuarios.create({ ...resto, oficinaId: oficina ?? null, arrendatarioId: arrendatario ?? null, passwordHash: await UsuariosService.hash(password) });
    }
    console.log(`[seed] Contratos por estado: ${resumen}`);

    const conteos = await Promise.all(todos.map(async (m) => `${m.collection.collectionName}=${await m.countDocuments()}`));
    console.log(`[seed] OK · ${conteos.reverse().join(' · ')}`);
  } finally {
    await app.close();
  }
}

/** Suma meses de calendario a una fecha YYYY-MM-DD (el día se ajusta al último del mes si no existe). */
function sumarMeses(fecha: string, meses: number): string {
  const [y, m, d] = fecha.split('-').map(Number);
  const ultimo = new Date(Date.UTC(y, m - 1 + meses + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 1 + meses, Math.min(d, ultimo))).toISOString().slice(0, 10);
}

const METODOS = ['transferencia', 'efectivo', 'deposito', 'tarjeta'] as const;

interface ModelosContrato {
  Contratos: Model<Contrato>;
  Pagos: Model<Pago>;
  Garantias: Model<Garantia>;
  Inmuebles: Model<Inmueble>;
}

/**
 * Crea los 20 contratos de la semilla. Para los que se activaron (activos, finalizados y el cancelado tras N cuotas)
 * genera las cuotas con la MISMA función que la API (`calcularCuotas`), sus abonos según el patrón de pago
 * y la garantía con su historial. Al final sincroniza el estado de los inmuebles (alquilado ↔ contrato activo).
 */
async function sembrarContratos(m: ModelosContrato, inmuebleId: Map<string, string>, arrendatarioId: Map<string, string>, hoy: string): Promise<string> {
  const ids: Types.ObjectId[] = [];
  const codigos: string[] = [];
  const secuencia = new Map<string, number>();
  let nAbono = 0;
  const abono = (fecha: string, monto: number) => {
    const metodo = METODOS[nAbono++ % METODOS.length];
    return { fecha: fecha > hoy ? hoy : fecha, monto, metodo, comprobante: metodo === 'efectivo' ? '' : `${metodo.slice(0, 3).toUpperCase()}-${100000 + nAbono * 7919}`, observacion: '' };
  };

  for (const [i, c] of datos.contratos.entries()) {
    const inmueble = await m.Inmuebles.findById(inmuebleId.get(c.inm));
    if (!inmueble) throw new Error(`Contrato semilla #${i + 1}: no existe ${c.inm}`);
    const fechaInicio = sumarDias(hoy, c.dIni);
    const fechaFin = sumarDias(sumarMeses(fechaInicio, c.meses), -1);
    const anio = fechaInicio.slice(0, 4);
    const n = (secuencia.get(anio) ?? 0) + 1;
    secuencia.set(anio, n);
    const codigo = `CTR-${anio}-${String(n).padStart(4, '0')}`;
    const activado = c.estado === 'activo' || c.estado === 'finalizado' || !!c.canceladoTras;
    const garantia = c.canon * (c.meses > 12 ? 2 : 1);
    const cierre =
      c.estado === 'finalizado' ? fechaFin : c.estado === 'cancelado' ? (c.canceladoTras ? sumarMeses(fechaInicio, c.canceladoTras) : sumarDias(hoy, -2)) : null;
    const anterior = c.anterior ? codigos[c.anterior - 1] : null;
    const [doc] = await m.Contratos.create([
      {
        codigo,
        inmuebleId: inmueble._id,
        propietarioId: inmueble.propietarioId,
        arrendatarioId: new Types.ObjectId(arrendatarioId.get(c.arr)),
        oficinaId: inmueble.oficinaResponsableId,
        fechaInicio,
        fechaFin,
        canonMensual: c.canon,
        garantia,
        diaVencimiento: c.dia,
        condiciones: c.condiciones ?? 'Pago mensual anticipado. Servicios básicos a cargo del arrendatario.',
        observaciones: anterior ? `Renovación de ${anterior}` : '',
        estado: c.estado,
        contratoAnteriorId: c.anterior ? ids[c.anterior - 1] : null,
        fechaActivacion: activado ? new Date(`${fechaInicio}T12:00:00Z`) : null,
        fechaCierre: cierre ? new Date(`${cierre}T12:00:00Z`) : null,
        motivoCierre:
          c.estado === 'finalizado'
            ? datos.contratos.some((x) => x.anterior === i + 1) ? 'Renovado' : 'Fin del contrato'
            : c.estado === 'cancelado' ? (c.canceladoTras ? 'Terminación anticipada por traslado del arrendatario' : 'El arrendatario desistió antes de firmar') : '',
      },
    ]);
    ids.push(doc._id);
    codigos.push(codigo);
    if (!activado) continue;

    // Cuotas y abonos
    let cuotas = calcularCuotas(fechaInicio, fechaFin, c.dia, c.canon);
    if (c.canceladoTras) cuotas = cuotas.slice(0, c.canceladoTras);
    const vencidas = cuotas.filter((q) => q.fechaVencimiento < hoy).map((q) => q.numeroCuota);
    const docsPagos = cuotas.map((q) => {
      let pagado = 0;
      const pasada = q.fechaVencimiento < hoy;
      if (c.estado !== 'activo') pagado = q.monto;
      else if (pasada) {
        const posicion = vencidas.indexOf(q.numeroCuota);
        const desdeFinal = vencidas.length - posicion;
        if (c.pago === 'moroso' && desdeFinal <= 2) pagado = 0;
        else if (c.pago === 'parcial' && desdeFinal === 1) pagado = Math.round(q.monto * 0.5 * 100) / 100;
        else pagado = q.monto;
      } else if (c.pago === 'parcial' && q.numeroCuota === (vencidas.at(-1) ?? 0) + 1) {
        pagado = Math.round(q.monto * 0.4 * 100) / 100; // abono adelantado de la próxima cuota
      }
      const abonos = pagado > 0 ? [abono(sumarDias(q.fechaVencimiento, -2), pagado)] : [];
      return {
        ...q,
        contratoId: doc._id,
        arrendatarioId: doc.arrendatarioId,
        inmuebleId: doc.inmuebleId,
        oficinaId: doc.oficinaId,
        pagado,
        estado: estadoPorMonto(q.monto, pagado),
        abonos,
      };
    });
    await m.Pagos.insertMany(docsPagos);

    // Garantía con su historial
    const movimientos: Record<string, unknown>[] = [
      { tipo: 'recepcion', monto: garantia, fecha: fechaInicio, justificacion: anterior ? `Garantía trasladada desde ${anterior}` : 'Garantía recibida al activar el contrato' },
    ];
    let descuentos = 0;
    let devuelto = 0;
    if (c.descuento) {
      descuentos = c.descuento[0];
      movimientos.push({ tipo: 'descuento', monto: descuentos, fecha: sumarDias(cierre ?? hoy, 3), justificacion: c.descuento[1] });
    }
    const renovadoPor = datos.contratos.findIndex((x) => x.anterior === i + 1);
    if (renovadoPor >= 0) {
      devuelto = garantia;
      movimientos.push({ tipo: 'devolucion', monto: garantia, fecha: sumarDias(fechaFin, 1), justificacion: 'Trasladada al contrato de renovación' });
    } else if (c.devolucion) {
      devuelto = c.devolucion === 'total' ? garantia - descuentos : c.devolucion;
      movimientos.push({ tipo: 'devolucion', monto: devuelto, fecha: sumarDias(cierre ?? hoy, 7), justificacion: c.devolucion === 'total' ? 'Devolución del saldo' : 'Devolución parcial' });
    }
    await m.Garantias.create({
      contratoId: doc._id,
      arrendatarioId: doc.arrendatarioId,
      oficinaId: doc.oficinaId,
      montoRecibido: garantia,
      totalDescuentos: descuentos,
      totalDevuelto: devuelto,
      saldo: garantia - descuentos - devuelto,
      movimientos,
    });
  }

  // Estado de los inmuebles: alquilado ⇔ tiene un contrato activo
  const activos = await m.Contratos.distinct('inmuebleId', { estado: 'activo' });
  await m.Inmuebles.updateMany({ _id: { $in: activos } }, { estado: 'alquilado' });
  await m.Inmuebles.updateMany({ _id: { $nin: activos }, estado: 'alquilado' }, { estado: 'disponible' });

  const porEstado = await m.Contratos.aggregate<{ _id: string; n: number }>([{ $group: { _id: '$estado', n: { $sum: 1 } } }, { $sort: { _id: 1 } }]);
  return porEstado.map((e) => `${e._id}=${e.n}`).join(' · ');
}

main().catch((err: unknown) => {
  console.error('[seed] ERROR:', err instanceof Error ? err.message : err);
  process.exit(1);
});

/**
 * `npm run seed`: idempotente. Vacía las colecciones, sincroniza índices e inserta los datos de demostración
 * en la base de `MONGODB_URI` (inmogestion360_fs). Cada registro se valida con los MISMOS DTO
 * (class-validator) que usa la API, así la semilla también cumple las reglas de negocio.
 */
import { Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { getConnectionToken, getModelToken } from '@nestjs/mongoose';
import type { Connection, Model } from 'mongoose';
import { InfraestructuraModules } from '../app.module.js';
import { Cliente } from '../clientes/cliente.schema.js';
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
    const todos: Model<never>[] = [Usuarios, Visitas, Inmuebles, Clientes, Propietarios, Oficinas] as unknown as Model<never>[];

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

    // Usuarios (bcrypt). 'oficina' es el código de la oficina del agente.
    for (const { u, dto } of usuariosValidados) {
      const { password, ...resto } = dto;
      const oficina = 'oficina' in u ? oficinaId.get(u.oficina) : undefined;
      if (u.rol === 'agente' && !oficina) throw new Error(`El agente ${u.email} necesita una oficina existente`);
      await Usuarios.create({ ...resto, oficinaId: oficina ?? null, passwordHash: await UsuariosService.hash(password) });
    }

    const conteos = await Promise.all(todos.map(async (m) => `${m.collection.collectionName}=${await m.countDocuments()}`));
    console.log(`[seed] OK · ${conteos.reverse().join(' · ')}`);
  } finally {
    await app.close();
  }
}

main().catch((err: unknown) => {
  console.error('[seed] ERROR:', err instanceof Error ? err.message : err);
  process.exit(1);
});

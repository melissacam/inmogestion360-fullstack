/**
 * `npm run seed` — idempotente: vacía las colecciones, sincroniza índices e inserta
 * los datos de demostración. Cada registro se valida con los MISMOS esquemas zod
 * que usa la API, así la semilla también cumple las reglas de negocio.
 */
import type { Model } from 'mongoose';
import { connectDB, disconnectDB } from '../config/db.js';
import { ClienteModel } from '../models/cliente.model.js';
import { InmuebleModel, modeloPorTipo } from '../models/inmueble.model.js';
import { OficinaModel } from '../models/oficina.model.js';
import { PropietarioModel } from '../models/propietario.model.js';
import { VisitaModel, type ICambioVisita } from '../models/visita.model.js';
import { inmuebleBodySchema } from '../schemas/inmueble.schema.js';
import { oficinaBodySchema } from '../schemas/oficina.schema.js';
import { clienteBodySchema, propietarioBodySchema } from '../schemas/persona.schema.js';
import { ahoraEcuador, sumarDias, validarFranja } from '../utils/tiempo.js';
import * as datos from './seed-data.js';

const DIA_MS = 86_400_000;
const haceDias = (n: number) => new Date(Date.now() - n * DIA_MS);

async function main(): Promise<void> {
  await connectDB();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const modelos: Model<any>[] = [VisitaModel, InmuebleModel, ClienteModel, PropietarioModel, OficinaModel];

  console.log('[seed] Limpiando colecciones…');
  for (const m of modelos) await m.deleteMany({});
  console.log('[seed] Sincronizando índices…');
  for (const m of modelos) await m.syncIndexes();

  // Oficinas
  const oficinas = await OficinaModel.insertMany(datos.oficinas.map((o) => oficinaBodySchema.parse(o)));
  const oficinaId = new Map(oficinas.map((o) => [o.codigo, String(o._id)]));

  // Propietarios y clientes (insertMany conserva el orden)
  const propietarios = await PropietarioModel.insertMany(datos.propietarios.map(({ clave: _c, ...p }) => propietarioBodySchema.parse(p)));
  const propietarioId = new Map<string, string>(datos.propietarios.map((p, i) => [p.clave, String(propietarios[i]._id)]));

  const clientes = await ClienteModel.insertMany(datos.clientes.map(({ clave: _c, ...c }) => clienteBodySchema.parse(c)));
  const clienteId = new Map<string, string>(datos.clientes.map((c, i) => [c.clave, String(clientes[i]._id)]));

  // Inmuebles: cada uno con su subclase (discriminator)
  const inmuebleId = new Map<string, string>();
  for (const item of datos.inmuebles) {
    const body = inmuebleBodySchema.parse({
      ...item.data,
      propietarioId: propietarioId.get(item.prop),
      oficinaResponsableId: oficinaId.get(item.resp),
      oficinaLlavesId: item.llaves ? oficinaId.get(item.llaves) : null,
    });
    const doc = await modeloPorTipo(body.tipo).create(body);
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
    const historial: ICambioVisita[] = [
      { fecha: haceDias(creadaHace), accion: 'creada', detalle: `Visita programada para el ${v.desde ? sumarDias(hoy, v.desde.dia) : fecha} a las ${v.desde?.hora ?? v.hora}` },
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
      historial.push({ fecha: haceDias(Math.max(-v.dia + 1, 1)), accion: 'cancelada', detalle: `Cancelada · Motivo: ${v.motivo ?? ''}`, anterior: { fecha, hora: v.hora, estado: 'programada' } });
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
  await VisitaModel.create(docsVisitas);

  const conteos = await Promise.all(modelos.map(async (m) => `${m.collection.collectionName}=${await m.countDocuments()}`));
  console.log(`[seed] OK · ${conteos.reverse().join(' · ')}`);
  await disconnectDB();
}

main().catch(async (err) => {
  console.error('[seed] ERROR:', err instanceof Error ? err.message : err);
  await disconnectDB().catch(() => {});
  process.exit(1);
});

import { Router } from 'express';
import mongoose from 'mongoose';
import { clientesController, oficinasController, propietariosController } from '../controllers/catalogos.controller.js';
import { inmueblesController } from '../controllers/inmuebles.controller.js';
import { estadisticasController, visitasController } from '../controllers/visitas.controller.js';
import { validarObjectId } from '../middlewares/object-id.middleware.js';
import { validate } from '../middlewares/validate.middleware.js';
import { inmuebleBodySchema, inmuebleQuerySchema, referenciaParamSchema } from '../schemas/inmueble.schema.js';
import { oficinaBodySchema, reasignarOficinaSchema } from '../schemas/oficina.schema.js';
import { clienteBodySchema, propietarioBodySchema, reasignarPropietarioSchema } from '../schemas/persona.schema.js';
import {
  cancelarVisitaSchema,
  crearVisitaSchema,
  disponibilidadQuerySchema,
  estadoVisitaSchema,
  reprogramarVisitaSchema,
  visitaQuerySchema,
} from '../schemas/visita.schema.js';

/** Router con `:id` validado como ObjectId en todas sus rutas. */
const routerConId = (): Router => {
  const r = Router();
  r.param('id', validarObjectId);
  return r;
};

// ── Oficinas ──
const oficinas = routerConId();
oficinas.get('/', oficinasController.listar);
oficinas.post('/', validate({ body: oficinaBodySchema }), oficinasController.crear);
oficinas.get('/:id', oficinasController.obtener);
oficinas.put('/:id', validate({ body: oficinaBodySchema }), oficinasController.actualizar);
oficinas.delete('/:id', oficinasController.eliminar);
oficinas.post('/:id/reasignar', validate({ body: reasignarOficinaSchema }), oficinasController.reasignar);

// ── Propietarios ──
const propietarios = routerConId();
propietarios.get('/', propietariosController.listar);
propietarios.post('/', validate({ body: propietarioBodySchema }), propietariosController.crear);
propietarios.get('/:id', propietariosController.obtener);
propietarios.put('/:id', validate({ body: propietarioBodySchema }), propietariosController.actualizar);
propietarios.delete('/:id', propietariosController.eliminar);
propietarios.post('/:id/reasignar', validate({ body: reasignarPropietarioSchema }), propietariosController.reasignar);

// ── Clientes ──
const clientes = routerConId();
clientes.get('/', clientesController.listar);
clientes.post('/', validate({ body: clienteBodySchema }), clientesController.crear);
clientes.get('/:id', clientesController.obtener);
clientes.put('/:id', validate({ body: clienteBodySchema }), clientesController.actualizar);
clientes.delete('/:id', clientesController.eliminar);

// ── Inmuebles ── (rutas estáticas antes de /:id)
const inmuebles = routerConId();
inmuebles.get('/', validate({ query: inmuebleQuerySchema }), inmueblesController.listar);
inmuebles.get('/referencia/:ref/disponible', validate({ params: referenciaParamSchema }), inmueblesController.referenciaDisponible);
inmuebles.post('/', validate({ body: inmuebleBodySchema }), inmueblesController.crear);
inmuebles.get('/:id', inmueblesController.obtener);
inmuebles.get('/:id/ficha', inmueblesController.ficha);
inmuebles.put('/:id', validate({ body: inmuebleBodySchema }), inmueblesController.actualizar);
inmuebles.delete('/:id', inmueblesController.eliminar);

// ── Visitas ──
const visitas = routerConId();
visitas.get('/', validate({ query: visitaQuerySchema }), visitasController.listar);
visitas.get('/disponibilidad', validate({ query: disponibilidadQuerySchema }), visitasController.disponibilidad);
visitas.post('/', validate({ body: crearVisitaSchema }), visitasController.crear);
visitas.get('/:id', visitasController.obtener);
visitas.patch('/:id/reprogramar', validate({ body: reprogramarVisitaSchema }), visitasController.reprogramar);
visitas.patch('/:id/cancelar', validate({ body: cancelarVisitaSchema }), visitasController.cancelar);
visitas.patch('/:id/estado', validate({ body: estadoVisitaSchema }), visitasController.cambiarEstado);
visitas.delete('/:id', visitasController.eliminar);

// ── API ──
export const apiRouter = Router();
apiRouter.get('/health', (_req, res) => {
  const estados = ['desconectado', 'conectado', 'conectando', 'desconectando'] as const;
  const db = estados[mongoose.connection.readyState as 0 | 1 | 2 | 3] ?? 'desconocido';
  res.status(db === 'conectado' ? 200 : 503).json({ data: { status: db === 'conectado' ? 'ok' : 'degradado', db, uptime: Math.round(process.uptime()) } });
});
apiRouter.use('/oficinas', oficinas);
apiRouter.use('/propietarios', propietarios);
apiRouter.use('/clientes', clientes);
apiRouter.use('/inmuebles', inmuebles);
apiRouter.use('/visitas', visitas);
apiRouter.get('/estadisticas', estadisticasController.obtener);

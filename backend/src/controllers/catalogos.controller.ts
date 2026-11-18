import type { Request, Response } from 'express';
import type { ClienteBody, PropietarioBody } from '../schemas/persona.schema.js';
import type { OficinaBody } from '../schemas/oficina.schema.js';
import { clientesService } from '../services/clientes.service.js';
import { oficinasService } from '../services/oficinas.service.js';
import { propietariosService } from '../services/propietarios.service.js';
import { enviar, enviarLista } from './respuesta.js';

type ConId = Request<{ id: string }>;

export const oficinasController = {
  listar: async (_req: Request, res: Response) => enviarLista(res, await oficinasService.listar()),
  obtener: async (req: ConId, res: Response) => enviar(res, await oficinasService.obtener(req.params.id)),
  crear: async (req: Request, res: Response) => enviar(res, await oficinasService.crear(req.body as OficinaBody), 201),
  actualizar: async (req: ConId, res: Response) => enviar(res, await oficinasService.actualizar(req.params.id, req.body as OficinaBody)),
  eliminar: async (req: ConId, res: Response) => enviar(res, await oficinasService.eliminar(req.params.id)),
  reasignar: async (req: ConId, res: Response) => {
    const { nuevaOficinaId, relacion } = req.body as { nuevaOficinaId: string; relacion: 'responsable' | 'llaves' | 'ambas' };
    enviar(res, await oficinasService.reasignar(req.params.id, nuevaOficinaId, relacion));
  },
};

export const propietariosController = {
  listar: async (_req: Request, res: Response) => enviarLista(res, await propietariosService.listar()),
  obtener: async (req: ConId, res: Response) => enviar(res, await propietariosService.obtener(req.params.id)),
  crear: async (req: Request, res: Response) => enviar(res, await propietariosService.crear(req.body as PropietarioBody), 201),
  actualizar: async (req: ConId, res: Response) =>
    enviar(res, await propietariosService.actualizar(req.params.id, req.body as PropietarioBody)),
  eliminar: async (req: ConId, res: Response) => enviar(res, await propietariosService.eliminar(req.params.id)),
  reasignar: async (req: ConId, res: Response) =>
    enviar(res, await propietariosService.reasignar(req.params.id, (req.body as { nuevoPropietarioId: string }).nuevoPropietarioId)),
};

export const clientesController = {
  listar: async (_req: Request, res: Response) => enviarLista(res, await clientesService.listar()),
  obtener: async (req: ConId, res: Response) => enviar(res, await clientesService.obtener(req.params.id)),
  crear: async (req: Request, res: Response) => enviar(res, await clientesService.crear(req.body as ClienteBody), 201),
  actualizar: async (req: ConId, res: Response) => enviar(res, await clientesService.actualizar(req.params.id, req.body as ClienteBody)),
  eliminar: async (req: ConId, res: Response) => enviar(res, await clientesService.eliminar(req.params.id)),
};

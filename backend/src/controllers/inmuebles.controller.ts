import type { Request, Response } from 'express';
import type { InmuebleBody, InmuebleQuery } from '../schemas/inmueble.schema.js';
import { inmueblesService } from '../services/inmuebles.service.js';
import { enviar, enviarLista } from './respuesta.js';

type ConId = Request<{ id: string }>;

export const inmueblesController = {
  listar: async (_req: Request, res: Response) => {
    const query = res.locals.query as InmuebleQuery;
    enviarLista(res, await inmueblesService.listar(query), { filtros: query });
  },
  obtener: async (req: ConId, res: Response) => enviar(res, await inmueblesService.obtener(req.params.id)),
  ficha: async (req: ConId, res: Response) => enviar(res, await inmueblesService.ficha(req.params.id)),
  referenciaDisponible: async (req: Request, res: Response) => {
    const { ref } = res.locals.params as { ref: string };
    const excluirId = typeof req.query.excluirId === 'string' ? req.query.excluirId : undefined;
    enviar(res, { referencia: ref, disponible: await inmueblesService.referenciaDisponible(ref, excluirId) });
  },
  crear: async (req: Request, res: Response) => enviar(res, await inmueblesService.crear(req.body as InmuebleBody), 201),
  actualizar: async (req: ConId, res: Response) => enviar(res, await inmueblesService.actualizar(req.params.id, req.body as InmuebleBody)),
  eliminar: async (req: ConId, res: Response) => enviar(res, await inmueblesService.eliminar(req.params.id)),
};

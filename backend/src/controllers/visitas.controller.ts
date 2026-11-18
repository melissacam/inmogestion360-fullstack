import type { Request, Response } from 'express';
import type {
  CrearVisitaBody,
  DisponibilidadQuery,
  EstadoVisitaBody,
  ReprogramarVisitaBody,
  VisitaQuery,
} from '../schemas/visita.schema.js';
import { estadisticasService } from '../services/estadisticas.service.js';
import { visitasService } from '../services/visitas.service.js';
import { enviar, enviarLista } from './respuesta.js';

type ConId = Request<{ id: string }>;

export const visitasController = {
  listar: async (_req: Request, res: Response) => enviarLista(res, await visitasService.listar(res.locals.query as VisitaQuery)),
  obtener: async (req: ConId, res: Response) => enviar(res, await visitasService.obtener(req.params.id)),
  disponibilidad: async (_req: Request, res: Response) =>
    enviar(res, await visitasService.disponibilidad(res.locals.query as DisponibilidadQuery)),
  crear: async (req: Request, res: Response) => enviar(res, await visitasService.crear(req.body as CrearVisitaBody), 201),
  reprogramar: async (req: ConId, res: Response) =>
    enviar(res, await visitasService.reprogramar(req.params.id, req.body as ReprogramarVisitaBody)),
  cancelar: async (req: ConId, res: Response) =>
    enviar(res, await visitasService.cancelar(req.params.id, (req.body as { motivo: string }).motivo)),
  cambiarEstado: async (req: ConId, res: Response) =>
    enviar(res, await visitasService.cambiarEstado(req.params.id, req.body as EstadoVisitaBody)),
  eliminar: async (req: ConId, res: Response) => enviar(res, await visitasService.eliminar(req.params.id)),
};

export const estadisticasController = {
  obtener: async (_req: Request, res: Response) => enviar(res, await estadisticasService.obtener()),
};

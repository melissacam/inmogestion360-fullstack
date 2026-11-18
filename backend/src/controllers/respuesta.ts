import type { Response } from 'express';

/** Formato de éxito consistente: `{ data, meta? }`. */
export function enviar(res: Response, data: unknown, status = 200, meta?: Record<string, unknown>): void {
  res.status(status).json(meta ? { data, meta } : { data });
}

/** Lista con `meta.total`. */
export function enviarLista(res: Response, data: unknown[], meta: Record<string, unknown> = {}): void {
  res.json({ data, meta: { total: data.length, ...meta } });
}

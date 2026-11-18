import type { RequestHandler } from 'express';
import type { z } from 'zod';

interface Esquemas {
  body?: z.ZodType;
  query?: z.ZodType;
  params?: z.ZodType;
}

/**
 * Valida body / query / params con zod. Si falla, el ZodError llega al
 * middleware de errores (→ 400). El body se sustituye por su versión saneada;
 * query y params validados quedan en `res.locals` (en Express 5 `req.query` es de solo lectura).
 */
export const validate =
  ({ body, query, params }: Esquemas): RequestHandler =>
  (req, res, next) => {
    if (params) res.locals.params = params.parse(req.params);
    if (query) res.locals.query = query.parse(req.query);
    if (body) req.body = body.parse(req.body ?? {});
    next();
  };

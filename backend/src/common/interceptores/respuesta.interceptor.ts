import { Injectable, StreamableFile, type CallHandler, type ExecutionContext, type NestInterceptor } from '@nestjs/common';
import { map, type Observable } from 'rxjs';
import { Pagina } from '../paginacion.js';

/**
 * Formato de éxito uniforme: `{ data }` para un recurso y `{ data, meta }` para listados paginados.
 * Los archivos (PDF, Excel, imágenes) se envían sin envolver.
 */
@Injectable()
export class RespuestaInterceptor implements NestInterceptor {
  intercept(_ctx: ExecutionContext, next: CallHandler): Observable<unknown> {
    return next.handle().pipe(
      map((valor: unknown) => {
        if (valor instanceof StreamableFile || Buffer.isBuffer(valor)) return valor;
        if (valor instanceof Pagina) return { data: valor.data, meta: valor.meta };
        return { data: valor ?? null };
      }),
    );
  }
}

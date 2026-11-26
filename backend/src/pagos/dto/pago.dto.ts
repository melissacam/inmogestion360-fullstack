import { ESTADOS_PAGO, METODOS_PAGO, type EstadoPago, type MetodoPago } from '../../common/dominio.js';
import { PaginationQueryDto } from '../../common/paginacion.js';
import { Enumerado, FechaOpcional, IdMongoOpcional, ListaQuery, Positivo, TextoOpcional, TextoQuery } from '../../common/validacion/decoradores.js';

export class RegistrarAbonoDto {
  @Positivo('El monto', { example: 300 }) monto: number;
  @Enumerado('El método de pago', METODOS_PAGO) metodo: MetodoPago;
  @FechaOpcional('La fecha del abono', { description: 'Por defecto, hoy' }) fecha?: string;
  @TextoOpcional('El comprobante', 80, { example: 'TRF-102938' }) comprobante?: string;
  @TextoOpcional('La observación', 500) observacion?: string;
}

export class PagosQueryDto extends PaginationQueryDto {
  @ListaQuery('estado', ESTADOS_PAGO) estado?: EstadoPago[];
  @IdMongoOpcional('contratoId') contratoId?: string;
  @IdMongoOpcional('arrendatarioId') arrendatarioId?: string;
  @IdMongoOpcional('oficinaId') oficinaId?: string;
  @FechaOpcional('desde', { description: 'Vencimiento desde' }) desde?: string;
  @FechaOpcional('hasta', { description: 'Vencimiento hasta' }) hasta?: string;
  @TextoQuery('periodo', 7, { example: '2026-12' }) periodo?: string;
}

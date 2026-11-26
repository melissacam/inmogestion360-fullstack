import { Controller, Get, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Roles } from '../auth/decoradores.js';
import { PERSONAL } from '../auth/roles.js';
import { ApiDatosLibres } from '../common/swagger.js';
import { FechaOpcional, IdMongoOpcional, NumeroQuery, TextoQuery } from '../common/validacion/decoradores.js';
import { ConsultasService } from './consultas.service.js';

export class ConsultaQueryDto {
  @TextoQuery('ciudad', 80) ciudad?: string;
  @NumeroQuery('precioMin') precioMin?: number;
  @NumeroQuery('precioMax') precioMax?: number;
  @NumeroQuery('dias', { default: 30 }) dias?: number;
  @FechaOpcional('desde') desde?: string;
  @FechaOpcional('hasta') hasta?: string;
  @IdMongoOpcional('oficinaId') oficinaId?: string;
  @IdMongoOpcional('inmuebleId') inmuebleId?: string;
  @IdMongoOpcional('arrendatarioId') arrendatarioId?: string;
}

/** Casos del apartado 13.1: un endpoint por caso (agregaciones en MongoDB). */
@ApiTags('Consultas 13.1')
@Roles(...PERSONAL)
@Controller('consultas')
export class ConsultasController {
  constructor(private readonly c: ConsultasService) {}

  @Get('casas-disponibles')
  @ApiOperation({ summary: '1. Casas disponibles por ciudad y rango de precios (ciudad, precioMin, precioMax)' })
  @ApiDatosLibres('Filas')
  casas(@Query() q: ConsultaQueryDto) {
    return this.c.casasDisponibles(q);
  }

  @Get('inmuebles-alquilados')
  @ApiOperation({ summary: '2. Inmuebles actualmente alquilados (oficinaId)' })
  @ApiDatosLibres('Filas')
  alquilados(@Query() q: ConsultaQueryDto) {
    return this.c.inmueblesAlquilados(q);
  }

  @Get('contratos-por-vencer')
  @ApiOperation({ summary: '3. Contratos que vencen en los próximos N días (dias=30, oficinaId)' })
  @ApiDatosLibres('Filas')
  porVencer(@Query() q: ConsultaQueryDto) {
    return this.c.contratosPorVencer(q);
  }

  @Get('arrendatarios-morosos')
  @ApiOperation({ summary: '4. Arrendatarios con pagos vencidos (oficinaId)' })
  @ApiDatosLibres('Filas')
  morosos(@Query() q: ConsultaQueryDto) {
    return this.c.arrendatariosMorosos(q);
  }

  @Get('ingresos')
  @ApiOperation({ summary: '5. Ingresos por período agrupados por mes (desde, hasta, oficinaId)' })
  @ApiDatosLibres('Filas')
  ingresos(@Query() q: ConsultaQueryDto) {
    return this.c.ingresos(q);
  }

  @Get('historial-inmueble')
  @ApiOperation({ summary: '6. Historial de alquileres por inmueble (inmuebleId opcional)' })
  @ApiDatosLibres('Filas')
  historial(@Query() q: ConsultaQueryDto) {
    return this.c.historialInmueble(q);
  }

  @Get('oficinas-contratos')
  @ApiOperation({ summary: '7. Oficinas con mayor número de contratos activos' })
  @ApiDatosLibres('Filas')
  oficinas() {
    return this.c.oficinasPorContratos();
  }

  @Get('pagos-pendientes')
  @ApiOperation({ summary: '8. Pagos pendientes por arrendatario (arrendatarioId, hasta)' })
  @ApiDatosLibres('Filas')
  pendientes(@Query() q: ConsultaQueryDto) {
    return this.c.pagosPendientes(q);
  }

  @Get('ocupacion')
  @ApiOperation({ summary: '9. Inmuebles con mayor ocupación en un período (desde, hasta)' })
  @ApiDatosLibres('Filas')
  ocupacion(@Query() q: ConsultaQueryDto) {
    return this.c.ocupacion(q);
  }

  @Get('garantias-pendientes')
  @ApiOperation({ summary: '10. Garantías pendientes de devolución (oficinaId)' })
  @ApiDatosLibres('Filas')
  garantias(@Query() q: ConsultaQueryDto) {
    return this.c.garantiasPendientes(q);
  }
}

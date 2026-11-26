import { Controller, Get, Param, ParseEnumPipe, Query, StreamableFile } from '@nestjs/common';
import { ApiOperation, ApiParam, ApiProduces, ApiTags } from '@nestjs/swagger';
import { Roles } from '../auth/decoradores.js';
import { PERSONAL } from '../auth/roles.js';
import { solicitudInvalida } from '../common/errores.js';
import { ApiErrores } from '../common/swagger.js';
import { FechaOpcional, IdMongoOpcional } from '../common/validacion/decoradores.js';
import { ReportesService, TIPOS_REPORTE, type TipoReporte } from './reportes.service.js';

export class ReporteQueryDto {
  @FechaOpcional('desde') desde?: string;
  @FechaOpcional('hasta') hasta?: string;
  @IdMongoOpcional('oficinaId') oficinaId?: string;
  @IdMongoOpcional('arrendatarioId', { description: 'Obligatorio en estado-cuenta' }) arrendatarioId?: string;
}

const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

@ApiTags('Reportes')
@Roles(...PERSONAL)
@Controller('reportes')
export class ReportesController {
  constructor(private readonly reportes: ReportesService) {}

  @Get(':tipo/excel')
  @ApiOperation({ summary: 'Descargar reporte en Excel (contratos, ingresos, pagos, estado-cuenta, garantias, oficinas)' })
  @ApiParam({ name: 'tipo', enum: TIPOS_REPORTE })
  @ApiProduces(XLSX)
  @ApiErrores(400, 404)
  async excel(
    @Param('tipo', new ParseEnumPipe(TIPOS_REPORTE, { exceptionFactory: () => solicitudInvalida(`Tipo de reporte inválido (${TIPOS_REPORTE.join(', ')})`) }))
    tipo: TipoReporte,
    @Query() q: ReporteQueryDto,
  ) {
    const { buffer, archivo } = await this.reportes.generar(tipo, q);
    return new StreamableFile(buffer, { type: XLSX, disposition: `attachment; filename="${archivo}"` });
  }
}

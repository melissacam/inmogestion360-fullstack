import { Controller, Get, Module } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Roles } from '../auth/decoradores.js';
import { PERSONAL } from '../auth/roles.js';
import { ApiDatosLibres } from '../common/swagger.js';
import { EstadisticasService } from './estadisticas.service.js';

@ApiTags('Estadísticas')
@Roles(...PERSONAL)
@Controller('estadisticas')
export class EstadisticasController {
  constructor(private readonly estadisticas: EstadisticasService) {}

  @Get()
  @ApiOperation({
    summary: 'Estadísticas generales (Fase 1)',
    description: 'Totales por ciudad, tipo, estado y modalidad, visitas y resumen por oficina. El frontend las usa para validar su dashboard.',
  })
  @ApiDatosLibres('Estadísticas calculadas con agregaciones')
  obtener() {
    return this.estadisticas.obtener();
  }
}

@Module({
  controllers: [EstadisticasController],
  providers: [EstadisticasService],
})
export class EstadisticasModule {}

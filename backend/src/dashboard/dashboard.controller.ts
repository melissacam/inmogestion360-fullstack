import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Roles } from '../auth/decoradores.js';
import { PERSONAL } from '../auth/roles.js';
import { ApiDatosLibres } from '../common/swagger.js';
import { DashboardService } from './dashboard.service.js';

@ApiTags('Dashboard')
@Roles(...PERSONAL)
@Controller('dashboard')
export class DashboardController {
  constructor(private readonly dashboard: DashboardService) {}

  @Get()
  @ApiOperation({ summary: 'KPIs y series del dashboard administrativo (agregaciones en el servidor)' })
  @ApiDatosLibres('Dashboard')
  obtener() {
    return this.dashboard.obtener();
  }
}

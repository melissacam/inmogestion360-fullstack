import { Module } from '@nestjs/common';
import { ConsultasModule } from '../consultas/consultas.module.js';
import { ReportesController } from './reportes.controller.js';
import { ReportesService } from './reportes.service.js';

@Module({ imports: [ConsultasModule], controllers: [ReportesController], providers: [ReportesService] })
export class ReportesModule {}

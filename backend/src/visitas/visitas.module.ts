import { Module } from '@nestjs/common';
import { VisitasController } from './visitas.controller.js';
import { VisitasService } from './visitas.service.js';

/** Los modelos los aporta ModelosModule (global). */
@Module({
  controllers: [VisitasController],
  providers: [VisitasService],
  exports: [VisitasService],
})
export class VisitasModule {}

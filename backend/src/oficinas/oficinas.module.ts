import { Module } from '@nestjs/common';
import { OficinasController } from './oficinas.controller.js';
import { OficinasService } from './oficinas.service.js';

/** Los modelos los aporta ModelosModule (global). */
@Module({
  controllers: [OficinasController],
  providers: [OficinasService],
  exports: [OficinasService],
})
export class OficinasModule {}

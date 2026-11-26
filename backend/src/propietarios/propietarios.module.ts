import { Module } from '@nestjs/common';
import { PropietariosController } from './propietarios.controller.js';
import { PropietariosService } from './propietarios.service.js';

/** Los modelos los aporta ModelosModule (global). */
@Module({
  controllers: [PropietariosController],
  providers: [PropietariosService],
  exports: [PropietariosService],
})
export class PropietariosModule {}

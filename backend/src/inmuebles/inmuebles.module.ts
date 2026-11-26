import { Module } from '@nestjs/common';
import { InmueblesController } from './inmuebles.controller.js';
import { InmueblesService } from './inmuebles.service.js';

/** Los modelos los aporta ModelosModule (global). */
@Module({
  controllers: [InmueblesController],
  providers: [InmueblesService],
  exports: [InmueblesService],
})
export class InmueblesModule {}

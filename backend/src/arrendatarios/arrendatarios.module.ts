import { Module } from '@nestjs/common';
import { ArrendatariosController } from './arrendatarios.controller.js';
import { ArrendatariosService } from './arrendatarios.service.js';

@Module({ controllers: [ArrendatariosController], providers: [ArrendatariosService], exports: [ArrendatariosService] })
export class ArrendatariosModule {}

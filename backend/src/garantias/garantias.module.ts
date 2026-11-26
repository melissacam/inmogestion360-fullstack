import { Module } from '@nestjs/common';
import { GarantiasController } from './garantias.controller.js';
import { GarantiasService } from './garantias.service.js';

@Module({ controllers: [GarantiasController], providers: [GarantiasService], exports: [GarantiasService] })
export class GarantiasModule {}

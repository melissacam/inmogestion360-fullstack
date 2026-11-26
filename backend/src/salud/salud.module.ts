import { Controller, Get, Module, ServiceUnavailableException } from '@nestjs/common';
import { InjectConnection } from '@nestjs/mongoose';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import type { Connection } from 'mongoose';
import { Public } from '../auth/decoradores.js';

const ESTADOS_BD = ['desconectado', 'conectado', 'conectando', 'desconectando'] as const;

@ApiTags('Salud')
@Public()
@Controller('health')
export class SaludController {
  constructor(@InjectConnection() private readonly conexion: Connection) {}

  @Get()
  @ApiOperation({ summary: 'Estado de la API y de la conexión a MongoDB' })
  @ApiResponse({ status: 200, description: 'API operativa', schema: { example: { data: { status: 'ok', db: 'conectado', base: 'inmogestion360_fs', uptime: 42 } } } })
  @ApiResponse({ status: 503, description: 'Sin conexión a la base de datos' })
  obtener() {
    const db = ESTADOS_BD[this.conexion.readyState as 0 | 1 | 2 | 3] ?? 'desconocido';
    if (db !== 'conectado') {
      throw new ServiceUnavailableException({ code: 'INTERNAL', message: `Base de datos ${db}`, details: { status: 'degradado', db } });
    }
    return { status: 'ok', db, base: this.conexion.name, uptime: Math.round(process.uptime()) };
  }
}

@Module({ controllers: [SaludController] })
export class SaludModule {}

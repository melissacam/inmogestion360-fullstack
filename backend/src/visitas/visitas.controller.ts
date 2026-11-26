import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { Roles } from '../auth/decoradores.js';
import { PERSONAL } from '../auth/roles.js';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { ParseObjectIdPipe } from '../common/pipes/parse-object-id.pipe.js';
import { ApiDatos, ApiDatosLibres, ApiErrores, ApiPaginado } from '../common/swagger.js';
import {
  CancelarVisitaDto,
  CrearVisitaDto,
  DisponibilidadQueryDto,
  EstadoVisitaDto,
  ReprogramarVisitaDto,
  VisitasQueryDto,
} from './dto/visita.dto.js';
import { Visita } from './visita.schema.js';
import { VisitasService } from './visitas.service.js';

@ApiTags('Visitas')
@Roles(...PERSONAL)
@Controller('visitas')
export class VisitasController {
  constructor(private readonly visitas: VisitasService) {}

  @Get()
  @ApiOperation({ summary: 'Agenda de visitas (paginada; filtros por inmueble, cliente, estado y rango de fechas)' })
  @ApiPaginado(Visita)
  @ApiErrores(400)
  listar(@Query() q: VisitasQueryDto) {
    return this.visitas.listar(q);
  }

  @Get('disponibilidad')
  @ApiOperation({
    summary: 'Disponibilidad de agenda',
    description: 'Con `hora`: ¿se puede usar esa franja? Sin `hora`: las 20 franjas del día (libre / ocupada / cliente / actual / pasada / fuera).',
  })
  @ApiDatosLibres('Disponibilidad')
  @ApiErrores(400)
  disponibilidad(@Query() q: DisponibilidadQueryDto) {
    return this.visitas.disponibilidad(q);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Obtener una visita con inmueble y cliente' })
  @ApiDatos(Visita)
  @ApiErrores(400, 404)
  obtener(@Param('id', ParseObjectIdPipe) id: string) {
    return this.visitas.obtener(id);
  }

  @Post()
  @ApiOperation({ summary: 'Programar una visita', description: 'Reglas 4 y 5: franja de 30 min en horario de atención, no en el pasado, sin choques (409).' })
  @ApiDatos(Visita, 201, 'Visita programada')
  @ApiErrores(400, 409)
  crear(@Body() datos: CrearVisitaDto) {
    return this.visitas.crear(datos);
  }

  @Patch(':id/reprogramar')
  @ApiOperation({ summary: 'Reprogramar una visita activa (queda en el historial)' })
  @ApiDatos(Visita)
  @ApiErrores(400, 404, 409)
  reprogramar(@Param('id', ParseObjectIdPipe) id: string, @Body() datos: ReprogramarVisitaDto) {
    return this.visitas.reprogramar(id, datos);
  }

  @Patch(':id/cancelar')
  @ApiOperation({ summary: 'Cancelar una visita activa con motivo' })
  @ApiDatos(Visita)
  @ApiErrores(400, 404, 409)
  cancelar(@Param('id', ParseObjectIdPipe) id: string, @Body() datos: CancelarVisitaDto) {
    return this.visitas.cancelar(id, datos.motivo ?? '');
  }

  @Patch(':id/estado')
  @ApiOperation({ summary: 'Marcar como realizada (impresión obligatoria; fecha y hora alcanzadas) o cancelada' })
  @ApiDatos(Visita)
  @ApiErrores(400, 404, 409)
  cambiarEstado(@Param('id', ParseObjectIdPipe) id: string, @Body() datos: EstadoVisitaDto) {
    return this.visitas.cambiarEstado(id, datos);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Eliminar una visita' })
  @ApiDatosLibres('Visita eliminada')
  @ApiErrores(400, 404)
  eliminar(@Param('id', ParseObjectIdPipe) id: string) {
    return this.visitas.eliminar(id);
  }
}

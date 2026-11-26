import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public, Roles } from '../auth/decoradores.js';
import { ParseObjectIdPipe } from '../common/pipes/parse-object-id.pipe.js';
import { ApiDatos, ApiDatosLibres, ApiErrores, ApiPaginado } from '../common/swagger.js';
import { ActualizarOficinaDto, CrearOficinaDto, OficinasQueryDto, ReasignarOficinaDto } from './dto/oficina.dto.js';
import { Oficina } from './oficina.schema.js';
import { OficinasService } from './oficinas.service.js';

@ApiTags('Oficinas')
@Controller('oficinas')
export class OficinasController {
  constructor(private readonly oficinas: OficinasService) {}

  @Get()
  @Public()
  @ApiOperation({ summary: 'Listar oficinas (paginado, filtro por ciudad, búsqueda libre y orden)' })
  @ApiPaginado(Oficina)
  @ApiErrores(400)
  listar(@Query() q: OficinasQueryDto) {
    return this.oficinas.listar(q);
  }

  @Get(':id')
  @Public()
  @ApiOperation({ summary: 'Obtener una oficina' })
  @ApiDatos(Oficina)
  @ApiErrores(400, 404)
  obtener(@Param('id', ParseObjectIdPipe) id: string) {
    return this.oficinas.obtener(id);
  }

  @Post()
  @Roles('admin')
  @ApiOperation({ summary: 'Crear una oficina (código único OF-XXX)' })
  @ApiDatos(Oficina, 201, 'Oficina creada')
  @ApiErrores(400, 409)
  crear(@Body() datos: CrearOficinaDto) {
    return this.oficinas.crear(datos);
  }

  @Put(':id')
  @Roles('admin')
  @ApiOperation({ summary: 'Actualizar una oficina (reemplazo completo)' })
  @ApiDatos(Oficina)
  @ApiErrores(400, 404, 409)
  actualizar(@Param('id', ParseObjectIdPipe) id: string, @Body() datos: ActualizarOficinaDto) {
    return this.oficinas.actualizar(id, datos);
  }

  @Delete(':id')
  @Roles('admin')
  @ApiOperation({ summary: 'Eliminar una oficina', description: 'Regla 6: 409 INTEGRITY si es responsable o custodia de llaves de algún inmueble.' })
  @ApiDatosLibres('Oficina eliminada', { _id: '665f…', codigo: 'OF-MCH' })
  @ApiErrores(400, 404, 409)
  eliminar(@Param('id', ParseObjectIdPipe) id: string) {
    return this.oficinas.eliminar(id);
  }

  @Post(':id/reasignar')
  @Roles('admin')
  @HttpCode(200)
  @ApiOperation({ summary: 'Reasignar en bloque los inmuebles de una oficina a otra (transacción)' })
  @ApiDatosLibres('Resultado de la reasignación', { origen: 'OF-MCH', destino: 'OF-PSJ', responsableReasignados: 3, llavesReasignadas: 1 })
  @ApiErrores(400, 404)
  reasignar(@Param('id', ParseObjectIdPipe) id: string, @Body() datos: ReasignarOficinaDto) {
    return this.oficinas.reasignar(id, datos.nuevaOficinaId, datos.relacion);
  }
}

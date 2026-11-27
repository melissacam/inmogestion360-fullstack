import { Body, Controller, Delete, Get, Param, Post, Put, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Roles, RolesMetodo, UsuarioActual } from '../auth/decoradores.js';
import { PERSONAL, type UsuarioAutenticado } from '../auth/roles.js';
import { ParseObjectIdPipe } from '../common/pipes/parse-object-id.pipe.js';
import { ApiDatos, ApiDatosLibres, ApiErrores, ApiPaginado } from '../common/swagger.js';
import { Arrendatario } from './arrendatario.schema.js';
import { ArrendatariosService } from './arrendatarios.service.js';
import { ActualizarArrendatarioDto, ArrendatariosQueryDto, CrearArrendatarioDto } from './dto/arrendatario.dto.js';

@ApiTags('Arrendatarios')
@Roles(...PERSONAL)
@Controller('arrendatarios')
export class ArrendatariosController {
  constructor(private readonly servicio: ArrendatariosService) {}

  @Get()
  @ApiOperation({ summary: 'Listar arrendatarios (paginado, búsqueda y filtro por estado)' })
  @ApiPaginado(Arrendatario)
  listar(@Query() q: ArrendatariosQueryDto) {
    return this.servicio.listar(q);
  }

  @Get('mi-historial')
  @RolesMetodo('arrendatario')
  @ApiOperation({ summary: 'Portal: contratos, pagos y garantía del arrendatario autenticado' })
  @ApiDatosLibres('Historial propio')
  propio(@UsuarioActual() u: UsuarioAutenticado) {
    return this.servicio.propio(u);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Obtener un arrendatario' })
  @ApiDatos(Arrendatario)
  @ApiErrores(400, 404)
  obtener(@Param('id', ParseObjectIdPipe) id: string) {
    return this.servicio.obtener(id);
  }

  @Get(':id/historial')
  @ApiOperation({ summary: 'Historial de contratos, pagos y garantías del arrendatario' })
  @ApiDatosLibres('Historial')
  @ApiErrores(400, 404)
  historial(@Param('id', ParseObjectIdPipe) id: string, @UsuarioActual() u: UsuarioAutenticado) {
    return this.servicio.historial(id, u);
  }

  @Post()
  @ApiOperation({ summary: 'Crear un arrendatario (identificación única)' })
  @ApiDatos(Arrendatario, 201)
  @ApiErrores(400, 409)
  crear(@Body() datos: CrearArrendatarioDto) {
    return this.servicio.crear(datos);
  }

  @Put(':id')
  @ApiOperation({ summary: 'Actualizar un arrendatario' })
  @ApiDatos(Arrendatario)
  @ApiErrores(400, 404, 409)
  actualizar(@Param('id', ParseObjectIdPipe) id: string, @Body() datos: ActualizarArrendatarioDto) {
    return this.servicio.actualizar(id, datos);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Eliminar un arrendatario (409 si tiene contratos)' })
  @ApiDatosLibres('Arrendatario eliminado')
  @ApiErrores(400, 404, 409)
  eliminar(@Param('id', ParseObjectIdPipe) id: string) {
    return this.servicio.eliminar(id);
  }
}

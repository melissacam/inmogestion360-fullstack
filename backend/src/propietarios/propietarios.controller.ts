import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Roles } from '../auth/decoradores.js';
import { PERSONAL } from '../auth/roles.js';
import { ParseObjectIdPipe } from '../common/pipes/parse-object-id.pipe.js';
import { ApiDatos, ApiDatosLibres, ApiErrores, ApiPaginado } from '../common/swagger.js';
import { ActualizarPropietarioDto, CrearPropietarioDto, PropietariosQueryDto, ReasignarPropietarioDto } from './dto/propietario.dto.js';
import { Propietario } from './propietario.schema.js';
import { PropietariosService } from './propietarios.service.js';

@ApiTags('Propietarios')
@Controller('propietarios')
export class PropietariosController {
  constructor(private readonly propietarios: PropietariosService) {}

  @Get()
  @Roles(...PERSONAL)
  @ApiOperation({ summary: 'Listar propietarios (paginado, búsqueda por cédula, nombre o correo)' })
  @ApiPaginado(Propietario)
  @ApiErrores(400)
  listar(@Query() q: PropietariosQueryDto) {
    return this.propietarios.listar(q);
  }

  @Get(':id')
  @Roles(...PERSONAL)
  @ApiOperation({ summary: 'Obtener un propietario' })
  @ApiDatos(Propietario)
  @ApiErrores(400, 404)
  obtener(@Param('id', ParseObjectIdPipe) id: string) {
    return this.propietarios.obtener(id);
  }

  @Post()
  @Roles(...PERSONAL)
  @ApiOperation({ summary: 'Crear un propietario (cédula única)' })
  @ApiDatos(Propietario, 201, 'Propietario creado')
  @ApiErrores(400, 409)
  crear(@Body() datos: CrearPropietarioDto) {
    return this.propietarios.crear(datos);
  }

  @Put(':id')
  @Roles(...PERSONAL)
  @ApiOperation({ summary: 'Actualizar un propietario' })
  @ApiDatos(Propietario)
  @ApiErrores(400, 404, 409)
  actualizar(@Param('id', ParseObjectIdPipe) id: string, @Body() datos: ActualizarPropietarioDto) {
    return this.propietarios.actualizar(id, datos);
  }

  @Delete(':id')
  @Roles('admin')
  @ApiOperation({ summary: 'Eliminar un propietario', description: 'Regla 6: 409 INTEGRITY si tiene inmuebles.' })
  @ApiDatosLibres('Propietario eliminado')
  @ApiErrores(400, 404, 409)
  eliminar(@Param('id', ParseObjectIdPipe) id: string) {
    return this.propietarios.eliminar(id);
  }

  @Post(':id/reasignar')
  @Roles('admin')
  @HttpCode(200)
  @ApiOperation({ summary: 'Reasignar todos los inmuebles del propietario a otro' })
  @ApiDatosLibres('Resultado de la reasignación', { reasignados: 2 })
  @ApiErrores(400, 404)
  reasignar(@Param('id', ParseObjectIdPipe) id: string, @Body() datos: ReasignarPropietarioDto) {
    return this.propietarios.reasignar(id, datos.nuevoPropietarioId);
  }
}

import { Body, Controller, Delete, Get, Param, Post, Put, Query } from '@nestjs/common';
import { Roles } from '../auth/decoradores.js';
import { PERSONAL } from '../auth/roles.js';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { ParseObjectIdPipe } from '../common/pipes/parse-object-id.pipe.js';
import { ApiDatos, ApiDatosLibres, ApiErrores, ApiPaginado } from '../common/swagger.js';
import { Cliente } from './cliente.schema.js';
import { ClientesService } from './clientes.service.js';
import { ActualizarClienteDto, ClientesQueryDto, CrearClienteDto } from './dto/cliente.dto.js';

@ApiTags('Clientes')
@Roles(...PERSONAL)
@Controller('clientes')
export class ClientesController {
  constructor(private readonly clientes: ClientesService) {}

  @Get()
  @ApiOperation({ summary: 'Listar clientes (paginado, búsqueda por cédula, nombre o correo)' })
  @ApiPaginado(Cliente)
  @ApiErrores(400)
  listar(@Query() q: ClientesQueryDto) {
    return this.clientes.listar(q);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Obtener un cliente' })
  @ApiDatos(Cliente)
  @ApiErrores(400, 404)
  obtener(@Param('id', ParseObjectIdPipe) id: string) {
    return this.clientes.obtener(id);
  }

  @Post()
  @ApiOperation({ summary: 'Crear un cliente (cédula única, preferencias opcionales)' })
  @ApiDatos(Cliente, 201, 'Cliente creado')
  @ApiErrores(400, 409)
  crear(@Body() datos: CrearClienteDto) {
    return this.clientes.crear(datos);
  }

  @Put(':id')
  @ApiOperation({ summary: 'Actualizar un cliente' })
  @ApiDatos(Cliente)
  @ApiErrores(400, 404, 409)
  actualizar(@Param('id', ParseObjectIdPipe) id: string, @Body() datos: ActualizarClienteDto) {
    return this.clientes.actualizar(id, datos);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Eliminar un cliente', description: 'Regla 6: 409 INTEGRITY si tiene visitas registradas.' })
  @ApiDatosLibres('Cliente eliminado')
  @ApiErrores(400, 404, 409)
  eliminar(@Param('id', ParseObjectIdPipe) id: string) {
    return this.clientes.eliminar(id);
  }
}

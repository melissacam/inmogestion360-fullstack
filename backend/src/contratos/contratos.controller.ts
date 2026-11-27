import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Roles, RolesMetodo, UsuarioActual } from '../auth/decoradores.js';
import { PERSONAL, TODOS, type UsuarioAutenticado } from '../auth/roles.js';
import { ParseObjectIdPipe } from '../common/pipes/parse-object-id.pipe.js';
import { ApiDatos, ApiDatosLibres, ApiErrores, ApiPaginado } from '../common/swagger.js';
import { Contrato } from './contrato.schema.js';
import { ContratosService } from './contratos.service.js';
import { ActualizarContratoDto, CerrarContratoDto, ContratosQueryDto, CrearContratoDto, RenovarContratoDto } from './dto/contrato.dto.js';

@ApiTags('Contratos')
@Roles(...PERSONAL)
@Controller('contratos')
export class ContratosController {
  constructor(private readonly servicio: ContratosService) {}

  @Get()
  @RolesMetodo(...TODOS)
  @ApiOperation({ summary: 'Listar contratos (el arrendatario sólo ve los suyos)' })
  @ApiPaginado(Contrato)
  listar(@Query() q: ContratosQueryDto, @UsuarioActual() u: UsuarioAutenticado) {
    return this.servicio.listar(q, u);
  }

  @Get(':id')
  @RolesMetodo(...TODOS)
  @ApiOperation({ summary: 'Obtener un contrato (403 si es de otro arrendatario)' })
  @ApiDatos(Contrato)
  @ApiErrores(400, 404)
  obtener(@Param('id', ParseObjectIdPipe) id: string, @UsuarioActual() u: UsuarioAutenticado) {
    return this.servicio.obtener(id, u);
  }

  @Post()
  @ApiOperation({ summary: 'Crear contrato (pendiente). 400 si fechaFin ≤ fechaInicio o canon ≤ 0; 409 si se superpone con otro activo' })
  @ApiDatos(Contrato, 201)
  @ApiErrores(400, 409)
  crear(@Body() d: CrearContratoDto) {
    return this.servicio.crear(d);
  }

  @Put(':id')
  @ApiOperation({ summary: 'Editar un contrato pendiente' })
  @ApiDatos(Contrato)
  @ApiErrores(400, 404, 409)
  actualizar(@Param('id', ParseObjectIdPipe) id: string, @Body() d: ActualizarContratoDto) {
    return this.servicio.actualizar(id, d);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Eliminar contrato (409 si tiene pagos: sólo se puede cancelar)' })
  @ApiDatosLibres('Contrato eliminado')
  @ApiErrores(400, 404, 409)
  eliminar(@Param('id', ParseObjectIdPipe) id: string) {
    return this.servicio.eliminar(id);
  }

  @Post(':id/activar')
  @HttpCode(200)
  @ApiOperation({ summary: 'Activar (transacción): genera cuotas y garantía; inmueble → alquilado' })
  @ApiDatos(Contrato)
  @ApiErrores(400, 404, 409)
  activar(@Param('id', ParseObjectIdPipe) id: string) {
    return this.servicio.activar(id);
  }

  @Post(':id/renovar')
  @HttpCode(200)
  @ApiOperation({ summary: 'Renovar: crea un contrato nuevo enlazado (activo) y finaliza el anterior' })
  @ApiDatos(Contrato)
  @ApiErrores(400, 404, 409)
  renovar(@Param('id', ParseObjectIdPipe) id: string, @Body() d: RenovarContratoDto) {
    return this.servicio.renovar(id, d);
  }

  @Post(':id/finalizar')
  @HttpCode(200)
  @ApiOperation({ summary: 'Finalizar (transacción): inmueble → disponible' })
  @ApiDatos(Contrato)
  @ApiErrores(400, 404, 409)
  finalizar(@Param('id', ParseObjectIdPipe) id: string, @Body() d: CerrarContratoDto) {
    return this.servicio.finalizar(id, d);
  }

  @Post(':id/cancelar')
  @HttpCode(200)
  @ApiOperation({ summary: 'Cancelar (transacción): inmueble → disponible si estaba activo' })
  @ApiDatos(Contrato)
  @ApiErrores(400, 404, 409)
  cancelar(@Param('id', ParseObjectIdPipe) id: string, @Body() d: CerrarContratoDto) {
    return this.servicio.cancelar(id, d);
  }
}

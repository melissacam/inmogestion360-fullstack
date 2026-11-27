import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Roles, RolesMetodo, UsuarioActual } from '../auth/decoradores.js';
import { PERSONAL, TODOS, type UsuarioAutenticado } from '../auth/roles.js';
import { ParseObjectIdPipe } from '../common/pipes/parse-object-id.pipe.js';
import { ApiDatos, ApiErrores, ApiPaginado } from '../common/swagger.js';
import { GarantiasQueryDto, MovimientoGarantiaDto } from './dto/garantia.dto.js';
import { Garantia } from './garantia.schema.js';
import { GarantiasService } from './garantias.service.js';

@ApiTags('Garantías')
@Roles(...PERSONAL)
@Controller('garantias')
export class GarantiasController {
  constructor(private readonly servicio: GarantiasService) {}

  @Get()
  @RolesMetodo(...TODOS)
  @ApiOperation({ summary: 'Listar garantías (conSaldo=true: por devolver)' })
  @ApiPaginado(Garantia)
  listar(@Query() q: GarantiasQueryDto, @UsuarioActual() u: UsuarioAutenticado) {
    return this.servicio.listar(q, u);
  }

  @Get(':id')
  @RolesMetodo(...TODOS)
  @ApiOperation({ summary: 'Obtener una garantía con su historial de movimientos' })
  @ApiDatos(Garantia)
  @ApiErrores(400, 404)
  obtener(@Param('id', ParseObjectIdPipe) id: string, @UsuarioActual() u: UsuarioAutenticado) {
    return this.servicio.obtener(id, u);
  }

  @Post(':id/movimientos')
  @ApiOperation({ summary: 'Registrar recepción, descuento (con justificación) o devolución (≤ saldo)' })
  @ApiDatos(Garantia, 201)
  @ApiErrores(400, 404)
  movimiento(@Param('id', ParseObjectIdPipe) id: string, @Body() d: MovimientoGarantiaDto, @UsuarioActual() u: UsuarioAutenticado) {
    return this.servicio.movimiento(id, d, u);
  }
}

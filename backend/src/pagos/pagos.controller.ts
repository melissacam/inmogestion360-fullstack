import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Roles, RolesMetodo, UsuarioActual } from '../auth/decoradores.js';
import { PERSONAL, TODOS, type UsuarioAutenticado } from '../auth/roles.js';
import { ParseObjectIdPipe } from '../common/pipes/parse-object-id.pipe.js';
import { ApiDatos, ApiErrores, ApiPaginado } from '../common/swagger.js';
import { PagosQueryDto, RegistrarAbonoDto } from './dto/pago.dto.js';
import { Pago } from './pago.schema.js';
import { PagosService } from './pagos.service.js';

@ApiTags('Pagos')
@Roles(...PERSONAL)
@Controller('pagos')
export class PagosController {
  constructor(private readonly servicio: PagosService) {}

  @Get()
  @RolesMetodo(...TODOS)
  @ApiOperation({ summary: 'Listar cuotas (estado efectivo: pendiente, parcial, pagado, vencido). El arrendatario ve sólo las suyas' })
  @ApiPaginado(Pago)
  listar(@Query() q: PagosQueryDto, @UsuarioActual() u: UsuarioAutenticado) {
    return this.servicio.listar(q, u);
  }

  @Get(':id')
  @RolesMetodo(...TODOS)
  @ApiOperation({ summary: 'Obtener una cuota con sus abonos' })
  @ApiDatos(Pago)
  @ApiErrores(400, 404)
  obtener(@Param('id', ParseObjectIdPipe) id: string, @UsuarioActual() u: UsuarioAutenticado) {
    return this.servicio.obtener(id, u);
  }

  @Post(':id/abonos')
  @ApiOperation({ summary: 'Registrar abono parcial o total (400 si supera el saldo)' })
  @ApiDatos(Pago, 201)
  @ApiErrores(400, 404, 409)
  abonar(@Param('id', ParseObjectIdPipe) id: string, @Body() d: RegistrarAbonoDto, @UsuarioActual() u: UsuarioAutenticado) {
    return this.servicio.abonar(id, d, u);
  }
}

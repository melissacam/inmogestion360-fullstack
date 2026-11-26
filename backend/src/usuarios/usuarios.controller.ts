import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Roles, UsuarioActual } from '../auth/decoradores.js';
import type { UsuarioAutenticado } from '../auth/roles.js';
import { ParseObjectIdPipe } from '../common/pipes/parse-object-id.pipe.js';
import { ApiDatos, ApiDatosLibres, ApiErrores, ApiPaginado } from '../common/swagger.js';
import { ActualizarUsuarioDto, CrearUsuarioDto, UsuariosQueryDto } from './dto/usuario.dto.js';
import { Usuario } from './usuario.schema.js';
import { UsuariosService } from './usuarios.service.js';

/** Gestión de usuarios: sólo administradores. `passwordHash` nunca se devuelve. */
@ApiTags('Usuarios')
@Roles('admin')
@Controller('usuarios')
export class UsuariosController {
  constructor(private readonly usuarios: UsuariosService) {}

  @Get()
  @ApiOperation({ summary: 'Listar usuarios (paginado; filtros rol, activo y búsqueda por correo/nombre)' })
  @ApiPaginado(Usuario)
  @ApiErrores(400)
  listar(@Query() q: UsuariosQueryDto) {
    return this.usuarios.listar(q);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Obtener un usuario' })
  @ApiDatos(Usuario)
  @ApiErrores(400, 404)
  obtener(@Param('id', ParseObjectIdPipe) id: string) {
    return this.usuarios.obtener(id);
  }

  @Post()
  @ApiOperation({ summary: 'Crear un usuario (contraseña ≥ 12 caracteres con mayúscula, minúscula, número y símbolo)' })
  @ApiDatos(Usuario, 201, 'Usuario creado')
  @ApiErrores(400, 409)
  crear(@Body() datos: CrearUsuarioDto) {
    return this.usuarios.crear(datos);
  }

  @Patch(':id')
  @ApiOperation({
    summary: 'Modificar un usuario (datos, rol, oficina, activo o restablecer contraseña)',
    description: '409 INVALID_STATE si se intenta desactivar el propio usuario o dejar el sistema sin administradores activos.',
  })
  @ApiDatos(Usuario)
  @ApiErrores(400, 404, 409)
  actualizar(@Param('id', ParseObjectIdPipe) id: string, @Body() datos: ActualizarUsuarioDto, @UsuarioActual() actual: UsuarioAutenticado) {
    return this.usuarios.actualizar(id, datos, actual);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Eliminar un usuario', description: '409 INVALID_STATE para el propio usuario o el último administrador activo.' })
  @ApiDatosLibres('Usuario eliminado', { _id: '665f…', email: 'agente@inmogestion360.ec' })
  @ApiErrores(400, 404, 409)
  eliminar(@Param('id', ParseObjectIdPipe) id: string, @UsuarioActual() actual: UsuarioAutenticado) {
    return this.usuarios.eliminar(id, actual);
  }
}

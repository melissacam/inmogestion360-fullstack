import { Body, Controller, Get, HttpCode, Patch, Post, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiDatos, ApiDatosLibres, ApiErrores } from '../common/swagger.js';
import { AuthService } from './auth.service.js';
import { Public, Roles, UsuarioActual } from './decoradores.js';
import { CambiarPasswordDto, LoginDto, PerfilDto, SesionDto } from './dto/auth.dto.js';
import { LoginThrottlerGuard } from './guards.js';
import { TODOS, type UsuarioAutenticado } from './roles.js';

@ApiTags('Autenticación')
@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Post('login')
  @Public()
  @UseGuards(LoginThrottlerGuard)
  @HttpCode(200)
  @ApiOperation({
    summary: 'Iniciar sesión → JWT (sub, rol, oficinaId?, arrendatarioId?)',
    description:
      'Error genérico «Credenciales inválidas» (401) tanto si el correo no existe como si la contraseña es incorrecta o el usuario está desactivado. ' +
      'Máximo 5 intentos por minuto por IP y correo (429).',
  })
  @ApiDatos(SesionDto, 200, 'Sesión iniciada')
  @ApiErrores(400, 401, 429)
  login(@Body() datos: LoginDto) {
    return this.auth.login(datos);
  }

  @Get('me')
  @Roles(...TODOS)
  @ApiOperation({ summary: 'Perfil del usuario autenticado' })
  @ApiDatos(PerfilDto)
  me(@UsuarioActual() usuario: UsuarioAutenticado) {
    return this.auth.perfil(usuario.sub);
  }

  @Patch('password')
  @Roles(...TODOS)
  @ApiOperation({ summary: 'Cambiar la contraseña propia (requiere la actual)' })
  @ApiDatosLibres('Contraseña cambiada', { cambiada: true })
  @ApiErrores(400)
  cambiarPassword(@UsuarioActual() usuario: UsuarioAutenticado, @Body() datos: CambiarPasswordDto) {
    return this.auth.cambiarPassword(usuario, datos);
  }
}

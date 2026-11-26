import { applyDecorators } from '@nestjs/common';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsDefined, IsIn, IsString, Matches, MaxLength, MinLength } from 'class-validator';
import { ROLES, type Rol } from '../../auth/roles.js';
import { PaginationQueryDto } from '../../common/paginacion.js';
import {
  Booleano,
  Correo,
  Enumerado,
  IdMongoOpcional,
  Opcional,
  TextoRequerido,
} from '../../common/validacion/decoradores.js';

export const PASSWORD_MIN = 12;

/**
 * Política de contraseñas: ≥ 12 caracteres con mayúscula, minúscula, número y símbolo.
 * (La misma regla valida las contraseñas de la semilla tomadas de `.env`.)
 */
export function ContrasenaFuerte(etiqueta = 'La contraseña', opcional = false) {
  return applyDecorators(
    opcional
      ? ApiPropertyOptional({ format: 'password', minLength: PASSWORD_MIN, writeOnly: true })
      : ApiProperty({ format: 'password', minLength: PASSWORD_MIN, writeOnly: true, example: 'Clave#Segura2026' }),
    ...(opcional ? [Opcional()] : [IsDefined({ message: `Campo obligatorio: ${etiqueta.toLowerCase()}` })]),
    IsString({ message: `${etiqueta} debe ser un texto` }),
    MinLength(PASSWORD_MIN, { message: `${etiqueta}: mínimo ${PASSWORD_MIN} caracteres` }),
    MaxLength(72, { message: `${etiqueta}: máximo 72 caracteres` }),
    Matches(/[a-z]/, { message: `${etiqueta} debe incluir al menos una minúscula` }),
    Matches(/[A-Z]/, { message: `${etiqueta} debe incluir al menos una mayúscula` }),
    Matches(/\d/, { message: `${etiqueta} debe incluir al menos un número` }),
    Matches(/[^A-Za-z0-9]/, { message: `${etiqueta} debe incluir al menos un símbolo` }),
  );
}

export class CrearUsuarioDto {
  @Correo({ example: 'agente.nuevo@inmogestion360.ec' })
  email: string;

  @TextoRequerido('Los nombres', 120, { example: 'Andrea Salazar' })
  nombres: string;

  @ContrasenaFuerte()
  password: string;

  @Enumerado('El rol', ROLES)
  rol: Rol;

  @IdMongoOpcional('La oficina', { description: 'Obligatoria para el rol agente' })
  oficinaId?: string | null;

  @IdMongoOpcional('El arrendatario', { description: 'Arrendatario vinculado (sólo rol arrendatario)' })
  arrendatarioId?: string | null;

  @Booleano('Activo', { default: true })
  activo?: boolean;
}

/** Edición por un admin: todo opcional (PATCH). `password` permite restablecer la contraseña. */
export class ActualizarUsuarioDto {
  @ApiPropertyOptional({ example: 'agente@inmogestion360.ec', format: 'email' })
  @Opcional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value))
  @Matches(/^[^\s@]+@[^\s@]+\.[^\s@]+$/, { message: 'Correo electrónico inválido' })
  email?: string;

  @ApiPropertyOptional({ maxLength: 120 })
  @Opcional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: 'Los nombres deben ser un texto' })
  @MinLength(1, { message: 'Campo obligatorio: los nombres' })
  @MaxLength(120, { message: 'Los nombres: máximo 120 caracteres' })
  nombres?: string;

  @ContrasenaFuerte('La contraseña', true)
  password?: string;

  @ApiPropertyOptional({ enum: ROLES })
  @Opcional()
  @IsIn(ROLES as unknown as string[], { message: `El rol debe ser uno de: ${ROLES.join(', ')}` })
  rol?: Rol;

  @IdMongoOpcional('La oficina')
  oficinaId?: string | null;

  @IdMongoOpcional('El arrendatario')
  arrendatarioId?: string | null;

  @ApiPropertyOptional({ type: Boolean })
  @Opcional()
  @IsBoolean({ message: 'Activo debe ser verdadero o falso' })
  activo?: boolean;
}

export class UsuariosQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: ROLES })
  @Opcional()
  @IsIn(ROLES as unknown as string[], { message: `rol debe ser uno de: ${ROLES.join(', ')}` })
  rol?: Rol;

  @ApiPropertyOptional({ enum: ['true', 'false'] })
  @Opcional()
  @IsIn(['true', 'false'], { message: 'activo debe ser true o false' })
  activo?: 'true' | 'false';
}

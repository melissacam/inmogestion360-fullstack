import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsDefined, IsEmail, IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { ROLES, type Rol } from '../roles.js';
import { ContrasenaFuerte } from '../../usuarios/dto/usuario.dto.js';

export class LoginDto {
  @ApiProperty({ example: 'admin@inmogestion360.ec', format: 'email' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value))
  @IsDefined({ message: 'Campo obligatorio: el correo electrónico' })
  @IsEmail({}, { message: 'Correo electrónico inválido' })
  email: string;

  @ApiProperty({ format: 'password', example: '(definida en backend/.env)' })
  @IsDefined({ message: 'Campo obligatorio: la contraseña' })
  @IsString({ message: 'La contraseña debe ser un texto' })
  @IsNotEmpty({ message: 'Campo obligatorio: la contraseña' })
  @MaxLength(72, { message: 'La contraseña: máximo 72 caracteres' })
  password: string;
}

export class CambiarPasswordDto {
  @ApiProperty({ format: 'password' })
  @IsDefined({ message: 'Campo obligatorio: la contraseña actual' })
  @IsString({ message: 'La contraseña actual debe ser un texto' })
  @IsNotEmpty({ message: 'Campo obligatorio: la contraseña actual' })
  @MaxLength(72, { message: 'La contraseña actual: máximo 72 caracteres' })
  actual: string;

  @ContrasenaFuerte('La nueva contraseña')
  nueva: string;
}

class OficinaResumenDto {
  @ApiProperty({ example: '665f1c2b9a1e4b0012345678' }) _id: string;
  @ApiProperty({ example: 'OF-MCH' }) codigo: string;
  @ApiProperty({ example: 'InmoGestión Machala' }) nombre: string;
  @ApiProperty({ example: 'Machala' }) ciudad: string;
}

export class PerfilDto {
  @ApiProperty({ example: '665f1c2b9a1e4b0012345678' }) _id: string;
  @ApiProperty({ example: 'admin@inmogestion360.ec' }) email: string;
  @ApiProperty({ example: 'Patricia Valarezo' }) nombres: string;
  @ApiProperty({ enum: ROLES }) rol: Rol;
  @ApiPropertyOptional({ nullable: true }) oficinaId: string | null;
  @ApiPropertyOptional({ type: OficinaResumenDto, nullable: true }) oficina?: OficinaResumenDto | null;
  @ApiPropertyOptional({ nullable: true }) arrendatarioId: string | null;
  @ApiPropertyOptional({ format: 'date-time', nullable: true }) ultimoAcceso: string | null;
}

export class SesionDto {
  @ApiProperty({ example: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9…' }) accessToken: string;
  @ApiProperty({ example: 'Bearer' }) tokenType: 'Bearer';
  @ApiProperty({ example: '2026-11-26T23:00:00.000Z', format: 'date-time' }) expiraEn: string;
  @ApiProperty({ type: PerfilDto }) usuario: PerfilDto;
}

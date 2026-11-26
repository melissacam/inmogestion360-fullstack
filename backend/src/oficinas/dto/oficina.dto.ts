import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsDefined, IsString, Matches } from 'class-validator';
import { PATRONES } from '../../common/dominio.js';
import { PaginationQueryDto } from '../../common/paginacion.js';
import { Correo, EnumeradoOpcional, IdMongo, Telefono, TextoQuery, TextoRequerido } from '../../common/validacion/decoradores.js';

export class CrearOficinaDto {
  @ApiProperty({ example: 'OF-MCH', pattern: '^OF-[A-Z]{2,5}$' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toUpperCase() : value))
  @IsDefined({ message: 'Campo obligatorio: el código' })
  @Matches(PATRONES.codigoOficina, { message: 'El código debe tener el formato OF-XXX (2 a 5 letras), ej. OF-MCH' })
  @IsString({ message: 'El código debe ser un texto' })
  codigo: string;

  @TextoRequerido('El nombre', 160, { example: 'InmoGestión Machala' })
  nombre: string;

  @TextoRequerido('La ciudad', 80, { example: 'Machala' })
  ciudad: string;

  @TextoRequerido('El cantón', 80, { example: 'Machala' })
  canton: string;

  @TextoRequerido('La dirección', 240, { example: 'Av. 25 de Junio y Guayas, piso 3' })
  direccion: string;

  @Telefono({ example: '072930450' })
  telefono: string;

  @Correo({ example: 'machala@inmogestion360.ec' })
  email: string;

  @TextoRequerido('El responsable', 120, { example: 'Ing. Patricia Valarezo' })
  responsable: string;
}

/** PUT: reemplazo completo (mismos campos y reglas que el alta, como en la Fase 1). */
export class ActualizarOficinaDto extends CrearOficinaDto {}

export class ReasignarOficinaDto {
  @IdMongo('La oficina de destino')
  nuevaOficinaId: string;

  @EnumeradoOpcional('La relación', ['responsable', 'llaves', 'ambas'], {
    default: 'ambas',
    description: 'Qué relación reasignar: oficina responsable, custodia de llaves o ambas',
  })
  relacion?: 'responsable' | 'llaves' | 'ambas';
}

export class OficinasQueryDto extends PaginationQueryDto {
  @TextoQuery('La ciudad', 80)
  ciudad?: string;
}

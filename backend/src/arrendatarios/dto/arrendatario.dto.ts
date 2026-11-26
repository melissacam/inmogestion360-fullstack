import { Matches } from 'class-validator';
import { ESTADOS_ARRENDATARIO, type EstadoArrendatario } from '../../common/dominio.js';
import { PaginationQueryDto } from '../../common/paginacion.js';
import {
  Correo,
  EnumeradoOpcional,
  ListaAnidada,
  Telefono,
  TextoOpcional,
  TextoRequerido,
} from '../../common/validacion/decoradores.js';

export class ReferenciaDto {
  @TextoRequerido('El nombre de la referencia', 120, { example: 'Carlos Pérez' })
  nombre: string;

  @Telefono()
  telefono: string;

  @TextoOpcional('La relación', 80, { example: 'Jefe inmediato' })
  relacion?: string;
}

export class CrearArrendatarioDto {
  @TextoRequerido('La identificación', 20, { example: '0706543210', description: 'Cédula (10), RUC (13) o pasaporte (5–20 alfanum.)' })
  @Matches(/^(\d{10}|\d{13}|[A-Za-z0-9]{5,20})$/, { message: 'Identificación inválida: cédula de 10 dígitos, RUC de 13 o pasaporte alfanumérico' })
  identificacion: string;

  @TextoRequerido('Los nombres', 80, { example: 'Ana Lucía' })
  nombres: string;

  @TextoRequerido('Los apellidos', 80, { example: 'Torres Vega' })
  apellidos: string;

  @Telefono()
  telefono: string;

  @Correo()
  email: string;

  @TextoOpcional('La dirección', 200)
  direccion?: string;

  @TextoOpcional('La ocupación', 100)
  ocupacion?: string;

  @ListaAnidada('Las referencias', () => ReferenciaDto, 5)
  referencias?: ReferenciaDto[];

  @EnumeradoOpcional('El estado', ESTADOS_ARRENDATARIO, { default: 'activo' })
  estado?: EstadoArrendatario;
}

export class ActualizarArrendatarioDto extends CrearArrendatarioDto {}

export class ArrendatariosQueryDto extends PaginationQueryDto {
  @EnumeradoOpcional('estado', ESTADOS_ARRENDATARIO)
  estado?: EstadoArrendatario;
}

import { PaginationQueryDto } from '../../common/paginacion.js';
import { Cedula, Correo, IdMongo, Telefono, TextoRequerido } from '../../common/validacion/decoradores.js';

export class CrearPropietarioDto {
  @Cedula()
  cedula: string;

  @TextoRequerido('Los nombres', 80, { example: 'María Fernanda' })
  nombres: string;

  @TextoRequerido('Los apellidos', 80, { example: 'Aguilar Romero' })
  apellidos: string;

  @Telefono()
  telefono: string;

  @Correo()
  email: string;

  @TextoRequerido('La dirección', 240, { example: 'Cdla. Las Brisas, Mz. 4 V. 12, Machala' })
  direccion: string;
}

export class ActualizarPropietarioDto extends CrearPropietarioDto {}

export class ReasignarPropietarioDto {
  @IdMongo('El propietario de destino')
  nuevoPropietarioId: string;
}

export class PropietariosQueryDto extends PaginationQueryDto {}

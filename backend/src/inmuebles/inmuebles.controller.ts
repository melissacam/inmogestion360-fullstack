import { Body, Controller, Delete, Get, Param, Post, Put, Query } from '@nestjs/common';
import { ApiBody, ApiExtraModels, ApiOperation, ApiQuery, ApiTags, getSchemaPath } from '@nestjs/swagger';
import { Public, Roles, UsuarioActual } from '../auth/decoradores.js';
import { esPersonal, PERSONAL, type UsuarioAutenticado } from '../auth/roles.js';
import { ParseObjectIdPipe } from '../common/pipes/parse-object-id.pipe.js';
import { ApiDatos, ApiDatosLibres, ApiErrores, ApiPaginado } from '../common/swagger.js';
import {
  CrearCasaDto,
  CrearDepartamentoDto,
  CrearEspacioOficinaDto,
  CrearLocalDto,
  CrearVillaDto,
  type InmuebleBodyDto,
} from './dto/inmueble.dto.js';
import { InmueblesQueryDto } from './dto/inmuebles-query.dto.js';
import { InmuebleBodyPipe } from './inmueble-body.pipe.js';
import { InmueblesService } from './inmuebles.service.js';
import { Inmueble } from './schemas/inmueble.schema.js';
import { Casa, Departamento, EspacioOficina, LocalComercial, Villa } from './schemas/subtipos.schema.js';

/** Vista del catálogo público: sin el propietario (dato personal reservado al personal interno). */
function vistaPublica<T>(inmueble: T): T {
  const plano = { ...(typeof (inmueble as { toJSON?: unknown }).toJSON === 'function' ? (inmueble as { toJSON: () => object }).toJSON() : inmueble) } as Record<string, unknown>;
  delete plano.propietarioId;
  delete plano.propietario;
  return plano as T;
}

const DTO_ALTA = [CrearCasaDto, CrearDepartamentoDto, CrearVillaDto, CrearLocalDto, CrearEspacioOficinaDto];

/** Cuerpo polimórfico: una de las 5 subclases, discriminada por `tipo`. */
const CuerpoInmueble = () =>
  ApiBody({
    description: 'Inmueble de una de las 5 subclases; los campos propios dependen de `tipo` (regla 3)',
    schema: {
      oneOf: DTO_ALTA.map((d) => ({ $ref: getSchemaPath(d) })),
      discriminator: {
        propertyName: 'tipo',
        mapping: {
          casa: getSchemaPath(CrearCasaDto),
          departamento: getSchemaPath(CrearDepartamentoDto),
          villa: getSchemaPath(CrearVillaDto),
          local: getSchemaPath(CrearLocalDto),
          oficina: getSchemaPath(CrearEspacioOficinaDto),
        },
      },
    },
  });

@ApiTags('Inmuebles')
@ApiExtraModels(...DTO_ALTA, Casa, Departamento, Villa, LocalComercial, EspacioOficina)
@Controller('inmuebles')
export class InmueblesController {
  constructor(private readonly inmuebles: InmueblesService) {}

  @Get()
  @Public()
  @ApiOperation({
    summary: 'Catálogo paginado con filtros combinables (público)',
    description: 'El filtro de modalidad venta/alquiler incluye "ambas". Al ordenar por precio, los que no tienen ese precio van al final.',
  })
  @ApiPaginado(Inmueble)
  @ApiErrores(400)
  async listar(@Query() q: InmueblesQueryDto, @UsuarioActual() usuario: UsuarioAutenticado | null) {
    const pagina = await this.inmuebles.listar(q);
    if (!esPersonal(usuario)) (pagina as { data: unknown[] }).data = pagina.data.map(vistaPublica);
    return pagina;
  }

  // Rutas estáticas antes de /:id (Express resuelve en orden de declaración).
  @Get('referencia/:ref/disponible')
  @Roles(...PERSONAL)
  @ApiOperation({ summary: 'Validador asíncrono: ¿está libre la referencia?' })
  @ApiQuery({ name: 'excluirId', required: false, description: 'Al editar: el propio inmueble no cuenta' })
  @ApiDatosLibres('Disponibilidad de la referencia', { referencia: 'INM-MCH-001', disponible: false })
  referenciaDisponible(@Param('ref') ref: string, @Query('excluirId') excluirId?: string) {
    return this.inmuebles.referenciaDisponible(ref, excluirId && /^[a-f\d]{24}$/i.test(excluirId) ? excluirId : undefined);
  }

  @Get(':id')
  @Public()
  @ApiOperation({
    summary: 'Detalle con oficina responsable y de llaves pobladas (público)',
    description: 'El propietario sólo se incluye para el personal (admin/agente) autenticado.',
  })
  @ApiDatos(Inmueble)
  @ApiErrores(400, 404)
  async obtener(@Param('id', ParseObjectIdPipe) id: string, @UsuarioActual() usuario: UsuarioAutenticado | null) {
    const inmueble = await this.inmuebles.obtener(id);
    return esPersonal(usuario) ? inmueble : vistaPublica(inmueble);
  }

  @Get(':id/ficha')
  @Roles(...PERSONAL)
  @ApiOperation({ summary: 'Datos de la ficha imprimible: inmueble, visitas con cliente y resumen' })
  @ApiDatosLibres('Ficha del inmueble')
  @ApiErrores(400, 404)
  ficha(@Param('id', ParseObjectIdPipe) id: string) {
    return this.inmuebles.ficha(id);
  }

  @Post()
  @Roles(...PERSONAL)
  @ApiOperation({ summary: 'Registrar un inmueble', description: 'Reglas 1–3: referencia única, precios > 0 y coherentes con la modalidad, campos obligatorios por tipo.' })
  @CuerpoInmueble()
  @ApiDatos(Inmueble, 201, 'Inmueble creado')
  @ApiErrores(400, 409)
  crear(@Body(InmuebleBodyPipe) datos: InmuebleBodyDto) {
    return this.inmuebles.crear(datos);
  }

  @Put(':id')
  @Roles(...PERSONAL)
  @ApiOperation({ summary: 'Actualizar un inmueble (el tipo es inmutable)' })
  @CuerpoInmueble()
  @ApiDatos(Inmueble)
  @ApiErrores(400, 404, 409)
  actualizar(@Param('id', ParseObjectIdPipe) id: string, @Body(InmuebleBodyPipe) datos: InmuebleBodyDto) {
    return this.inmuebles.actualizar(id, datos);
  }

  @Delete(':id')
  @Roles('admin')
  @ApiOperation({ summary: 'Eliminar un inmueble', description: 'Regla 6: 409 con visitas activas. Regla 7: las históricas se conservan con un snapshot (transacción).' })
  @ApiDatosLibres('Inmueble eliminado', { _id: '665f…', referencia: 'INM-MCH-001', visitasHistoricasConservadas: 2 })
  @ApiErrores(400, 404, 409)
  eliminar(@Param('id', ParseObjectIdPipe) id: string) {
    return this.inmuebles.eliminar(id);
  }
}

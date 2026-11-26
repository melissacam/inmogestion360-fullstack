import { Body, Controller, Delete, Get, Param, Post, Put, Query } from '@nestjs/common';
import { ApiBody, ApiExtraModels, ApiOperation, ApiQuery, ApiTags, getSchemaPath } from '@nestjs/swagger';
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
  @ApiOperation({
    summary: 'Catálogo paginado con filtros combinables',
    description: 'El filtro de modalidad venta/alquiler incluye "ambas". Al ordenar por precio, los que no tienen ese precio van al final.',
  })
  @ApiPaginado(Inmueble)
  @ApiErrores(400)
  listar(@Query() q: InmueblesQueryDto) {
    return this.inmuebles.listar(q);
  }

  // Rutas estáticas antes de /:id (Express resuelve en orden de declaración).
  @Get('referencia/:ref/disponible')
  @ApiOperation({ summary: 'Validador asíncrono: ¿está libre la referencia?' })
  @ApiQuery({ name: 'excluirId', required: false, description: 'Al editar: el propio inmueble no cuenta' })
  @ApiDatosLibres('Disponibilidad de la referencia', { referencia: 'INM-MCH-001', disponible: false })
  referenciaDisponible(@Param('ref') ref: string, @Query('excluirId') excluirId?: string) {
    return this.inmuebles.referenciaDisponible(ref, excluirId && /^[a-f\d]{24}$/i.test(excluirId) ? excluirId : undefined);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Detalle con propietario, oficina responsable y oficina de llaves poblados' })
  @ApiDatos(Inmueble)
  @ApiErrores(400, 404)
  obtener(@Param('id', ParseObjectIdPipe) id: string) {
    return this.inmuebles.obtener(id);
  }

  @Get(':id/ficha')
  @ApiOperation({ summary: 'Datos de la ficha imprimible: inmueble, visitas con cliente y resumen' })
  @ApiDatosLibres('Ficha del inmueble')
  @ApiErrores(400, 404)
  ficha(@Param('id', ParseObjectIdPipe) id: string) {
    return this.inmuebles.ficha(id);
  }

  @Post()
  @ApiOperation({ summary: 'Registrar un inmueble', description: 'Reglas 1–3: referencia única, precios > 0 y coherentes con la modalidad, campos obligatorios por tipo.' })
  @CuerpoInmueble()
  @ApiDatos(Inmueble, 201, 'Inmueble creado')
  @ApiErrores(400, 409)
  crear(@Body(InmuebleBodyPipe) datos: InmuebleBodyDto) {
    return this.inmuebles.crear(datos);
  }

  @Put(':id')
  @ApiOperation({ summary: 'Actualizar un inmueble (el tipo es inmutable)' })
  @CuerpoInmueble()
  @ApiDatos(Inmueble)
  @ApiErrores(400, 404, 409)
  actualizar(@Param('id', ParseObjectIdPipe) id: string, @Body(InmuebleBodyPipe) datos: InmuebleBodyDto) {
    return this.inmuebles.actualizar(id, datos);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Eliminar un inmueble', description: 'Regla 6: 409 con visitas activas. Regla 7: las históricas se conservan con un snapshot (transacción).' })
  @ApiDatosLibres('Inmueble eliminado', { _id: '665f…', referencia: 'INM-MCH-001', visitasHistoricasConservadas: 2 })
  @ApiErrores(400, 404, 409)
  eliminar(@Param('id', ParseObjectIdPipe) id: string) {
    return this.inmuebles.eliminar(id);
  }
}

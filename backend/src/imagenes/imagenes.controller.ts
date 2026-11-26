import { Controller, Delete, Get, Param, Patch, Post, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBody, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { memoryStorage } from 'multer';
import { Public, Roles } from '../auth/decoradores.js';
import { PERSONAL } from '../auth/roles.js';
import { ParseObjectIdPipe } from '../common/pipes/parse-object-id.pipe.js';
import { ApiDatos, ApiDatosLibres, ApiErrores } from '../common/swagger.js';
import { Imagen } from './imagen.schema.js';
import { ImagenesService } from './imagenes.service.js';

/** El límite de multer es algo mayor que el permitido para responder con un 413 propio y legible. */
const LIMITE_MULTER = 6 * 1024 * 1024;

@ApiTags('Imágenes')
@Controller('inmuebles/:id/imagenes')
export class ImagenesController {
  constructor(private readonly servicio: ImagenesService) {}

  @Get()
  @Public()
  @ApiOperation({ summary: 'Listar imágenes subidas del inmueble (la principal primero)' })
  listar(@Param('id', ParseObjectIdPipe) id: string) {
    return this.servicio.listar(id);
  }

  @Post()
  @Roles(...PERSONAL)
  @UseInterceptors(FileInterceptor('archivo', { storage: memoryStorage(), limits: { fileSize: LIMITE_MULTER, files: 1 } }))
  @ApiConsumes('multipart/form-data')
  @ApiBody({ schema: { type: 'object', required: ['archivo'], properties: { archivo: { type: 'string', format: 'binary' } } } })
  @ApiOperation({ summary: 'Subir imagen (JPG, PNG o WEBP; máx. 5 MB). La primera queda como principal' })
  @ApiDatos(Imagen, 201)
  @ApiErrores(400, 404, 413)
  subir(@Param('id', ParseObjectIdPipe) id: string, @UploadedFile() archivo: Express.Multer.File) {
    return this.servicio.subir(id, archivo);
  }

  @Patch(':imagenId/principal')
  @Roles(...PERSONAL)
  @ApiOperation({ summary: 'Marcar como imagen principal' })
  @ApiDatos(Imagen)
  @ApiErrores(400, 404)
  principal(@Param('id', ParseObjectIdPipe) id: string, @Param('imagenId', ParseObjectIdPipe) imagenId: string) {
    return this.servicio.marcarPrincipal(id, imagenId);
  }

  @Delete(':imagenId')
  @Roles(...PERSONAL)
  @ApiOperation({ summary: 'Eliminar imagen (borra también el archivo)' })
  @ApiDatosLibres('Imagen eliminada')
  @ApiErrores(400, 404)
  eliminar(@Param('id', ParseObjectIdPipe) id: string, @Param('imagenId', ParseObjectIdPipe) imagenId: string) {
    return this.servicio.eliminar(id, imagenId);
  }
}

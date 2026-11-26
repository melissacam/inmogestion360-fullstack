import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { randomUUID } from 'node:crypto';
import { mkdir, unlink, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { Types, type Model } from 'mongoose';
import { errorHttp, noEncontrado, solicitudInvalida } from '../common/errores.js';
import { obtenerOFallar } from '../common/mongo.js';
import type { VariablesEntorno } from '../config/entorno.js';
import { Inmueble } from '../inmuebles/schemas/inmueble.schema.js';
import { Imagen } from './imagen.schema.js';

/** Formatos permitidos: se valida el tipo declarado Y la firma real del archivo (magic bytes). */
const FORMATOS: Record<string, { ext: string; firma: (b: Buffer) => boolean }> = {
  'image/jpeg': { ext: 'jpg', firma: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  'image/png': { ext: 'png', firma: (b) => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) },
  'image/webp': { ext: 'webp', firma: (b) => b.subarray(0, 4).toString('ascii') === 'RIFF' && b.subarray(8, 12).toString('ascii') === 'WEBP' },
};
export const MIMES_PERMITIDOS = Object.keys(FORMATOS);

export const directorioUploads = (config: ConfigService<VariablesEntorno, true>) => resolve(config.get('UPLOADS_DIR', { infer: true }));

@Injectable()
export class ImagenesService {
  private readonly dir: string;
  private readonly maxBytes: number;

  constructor(
    config: ConfigService<VariablesEntorno, true>,
    @InjectModel(Imagen.name) private readonly imagenes: Model<Imagen>,
    @InjectModel(Inmueble.name) private readonly inmuebles: Model<Inmueble>,
  ) {
    this.dir = directorioUploads(config);
    this.maxBytes = config.get('MAX_UPLOAD_MB', { infer: true }) * 1024 * 1024;
  }

  listar(inmuebleId: string) {
    return this.imagenes.find({ inmuebleId: new Types.ObjectId(inmuebleId) }).sort({ principal: -1, createdAt: 1 });
  }

  async subir(inmuebleId: string, archivo: Express.Multer.File | undefined) {
    const inmueble = await obtenerOFallar(this.inmuebles, inmuebleId, 'Inmueble');
    if (!archivo) throw solicitudInvalida('Los datos enviados no son válidos', [{ campo: 'archivo', mensaje: 'Adjunte una imagen en el campo "archivo"' }]);
    if (archivo.size > this.maxBytes) throw errorHttp(413, 'PAYLOAD_TOO_LARGE', `La imagen supera el máximo de ${this.maxBytes / 1024 / 1024} MB`);
    const formato = FORMATOS[archivo.mimetype];
    if (!formato || !formato.firma(archivo.buffer)) {
      throw solicitudInvalida('Formato no permitido: sólo JPG, PNG o WEBP', [{ campo: 'archivo', mensaje: 'Formato no permitido: sólo JPG, PNG o WEBP' }]);
    }
    await mkdir(this.dir, { recursive: true });
    const nombre = `${inmueble._id}-${randomUUID()}.${formato.ext}`;
    await writeFile(join(this.dir, nombre), archivo.buffer);
    const primera = !(await this.imagenes.exists({ inmuebleId: inmueble._id }));
    const img = await this.imagenes.create({
      inmuebleId: inmueble._id,
      archivo: nombre,
      url: `/uploads/${nombre}`,
      nombreOriginal: archivo.originalname.slice(0, 200),
      mime: archivo.mimetype,
      tamano: archivo.size,
      principal: false,
    });
    return primera ? this.marcarPrincipal(inmuebleId, String(img._id)) : img;
  }

  private async buscar(inmuebleId: string, imagenId: string) {
    const img = await this.imagenes.findOne({ _id: imagenId, inmuebleId });
    if (!img) throw noEncontrado('Imagen no encontrada', { imagenId });
    return img;
  }

  /** La principal también se refleja en `inmueble.imagenPrincipal` (la usa el catálogo de la Fase 1). */
  async marcarPrincipal(inmuebleId: string, imagenId: string) {
    const img = await this.buscar(inmuebleId, imagenId);
    await this.imagenes.updateMany({ inmuebleId: img.inmuebleId }, { principal: false });
    img.principal = true;
    await img.save();
    await this.inmuebles.updateOne({ _id: img.inmuebleId }, { imagenPrincipal: img.url });
    return img;
  }

  async eliminar(inmuebleId: string, imagenId: string) {
    const img = await this.buscar(inmuebleId, imagenId);
    await img.deleteOne();
    await unlink(join(this.dir, img.archivo)).catch(() => undefined);
    if (img.principal) {
      const otra = await this.imagenes.findOne({ inmuebleId: img.inmuebleId }).sort({ createdAt: 1 });
      if (otra) await this.marcarPrincipal(inmuebleId, String(otra._id));
      else {
        // Sin imágenes subidas: vuelve a la primera de la galería por URL (si existe) para no dejar un enlace roto.
        const inm = await this.inmuebles.findById(img.inmuebleId).select('galeria');
        const respaldo = inm?.galeria?.[0]?.url;
        if (respaldo) await this.inmuebles.updateOne({ _id: img.inmuebleId }, { imagenPrincipal: respaldo });
      }
    }
    return { _id: img._id, archivo: img.archivo };
  }
}

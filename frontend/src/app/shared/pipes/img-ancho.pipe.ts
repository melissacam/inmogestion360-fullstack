import { Pipe, type PipeTransform } from '@angular/core';

/** Hosts de imágenes que aceptan el ancho por query (`?w=`): se pide sólo el tamaño necesario. */
const REDIMENSIONABLES = new Set(['images.unsplash.com']);

/**
 * Ajusta el ancho pedido al CDN de la imagen: `url | imgAncho: 640`.
 * Las tarjetas y miniaturas no descargan la foto de 1200 px; el visor sí usa la original.
 * Otras URLs (o inválidas) se devuelven tal cual, para que el fallback siga funcionando.
 */
@Pipe({ name: 'imgAncho' })
export class ImgAnchoPipe implements PipeTransform {
  transform(url: string | null | undefined, ancho: number): string {
    if (!url) return '';
    try {
      const u = new URL(url);
      if (!REDIMENSIONABLES.has(u.hostname)) return url;
      u.searchParams.set('w', String(Math.round(ancho)));
      return u.toString();
    } catch {
      return url;
    }
  }
}

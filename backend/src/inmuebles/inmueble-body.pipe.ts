import { Injectable, type PipeTransform } from '@nestjs/common';
import type { ClassConstructor } from 'class-transformer';
import { TIPOS_INMUEBLE, type TipoInmueble } from '../common/dominio.js';
import type { DetalleCampo } from '../common/errores.js';
import { errorDeValidacion, validarDto } from '../common/validacion/errores-validacion.js';
import { DTO_POR_TIPO, type InmuebleBodyDto } from './dto/inmueble.dto.js';

/** Regla 2: precios coherentes con la modalidad (errores en `precio.venta` / `precio.alquilerMensual`). */
export function problemasDePrecio(dto: Pick<InmuebleBodyDto, 'modalidad' | 'precio'>): DetalleCampo[] {
  const { venta, alquilerMensual } = dto.precio ?? {};
  const tieneVenta = venta != null;
  const tieneAlquiler = alquilerMensual != null;
  const problemas: DetalleCampo[] = [];
  if (dto.modalidad !== 'alquiler' && !tieneVenta) {
    problemas.push({ campo: 'precio.venta', mensaje: `El precio de venta es obligatorio para la modalidad "${dto.modalidad}"` });
  }
  if (dto.modalidad !== 'venta' && !tieneAlquiler) {
    problemas.push({ campo: 'precio.alquilerMensual', mensaje: `El canon de alquiler es obligatorio para la modalidad "${dto.modalidad}"` });
  }
  if (dto.modalidad === 'venta' && tieneAlquiler) {
    problemas.push({ campo: 'precio.alquilerMensual', mensaje: 'Precio incompatible: un inmueble solo en venta no debe tener canon de alquiler' });
  }
  if (dto.modalidad === 'alquiler' && tieneVenta) {
    problemas.push({ campo: 'precio.venta', mensaje: 'Precio incompatible: un inmueble solo en alquiler no debe tener precio de venta' });
  }
  return problemas;
}

/** Valida y transforma un cuerpo de inmueble eligiendo el DTO de la subclase por `tipo` (regla 3) y aplica la regla 2. */
export async function validarInmueble(valor: unknown): Promise<InmuebleBodyDto> {
  const tipo = (valor as { tipo?: unknown } | null)?.tipo;
  if (typeof tipo !== 'string' || !(TIPOS_INMUEBLE as readonly string[]).includes(tipo)) {
    throw errorDeValidacion([{ campo: 'tipo', mensaje: `El tipo debe ser uno de: ${TIPOS_INMUEBLE.join(', ')}` }]);
  }
  const dto = await validarDto(DTO_POR_TIPO[tipo as TipoInmueble] as ClassConstructor<InmuebleBodyDto>, valor);
  const precio = problemasDePrecio(dto);
  if (precio.length) throw errorDeValidacion(precio);
  return dto;
}

@Injectable()
export class InmuebleBodyPipe implements PipeTransform<unknown, Promise<InmuebleBodyDto>> {
  transform(valor: unknown): Promise<InmuebleBodyDto> {
    return validarInmueble(valor);
  }
}

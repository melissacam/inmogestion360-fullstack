import { ValidationPipe, type ValidationError } from '@nestjs/common';
import { plainToInstance, type ClassConstructor } from 'class-transformer';
import { validate } from 'class-validator';
import { solicitudInvalida, type DetalleCampo } from '../errores.js';

/** Mensajes por defecto de class-validator que no llevan mensaje propio, en español. */
function traducir(restriccion: string, mensaje: string, campo: string): string {
  if (restriccion === 'whitelistValidation') return `El campo "${campo}" no está permitido`;
  if (restriccion === 'nestedValidation') return `"${campo}" debe ser un objeto válido`;
  if (/must be an object|nested property/i.test(mensaje)) return `"${campo}" debe ser un objeto`;
  if (/must be an array/i.test(mensaje)) return `"${campo}" debe ser una lista`;
  return mensaje;
}

/** Aplana el árbol de errores de class-validator a `[{ campo: 'precio.venta', mensaje }]`. */
export function aplanarErrores(errores: ValidationError[], prefijo = ''): DetalleCampo[] {
  const salida: DetalleCampo[] = [];
  for (const e of errores) {
    const campo = prefijo ? `${prefijo}.${e.property}` : e.property;
    const restricciones = Object.entries(e.constraints ?? {});
    // Sólo el primer mensaje por campo: el formulario muestra uno bajo cada input.
    if (restricciones.length) {
      const [nombre, mensaje] = restricciones[restricciones.length - 1];
      salida.push({ campo, mensaje: traducir(nombre, mensaje, campo) });
    }
    if (e.children?.length) salida.push(...aplanarErrores(e.children, campo));
  }
  return salida;
}

export const MENSAJE_VALIDACION = 'Los datos enviados no son válidos';

/** 400 con el formato común: `details` = lista de errores por campo. */
export const errorDeValidacion = (detalles: DetalleCampo[]) => solicitudInvalida(MENSAJE_VALIDACION, detalles);

/** ValidationPipe global: whitelist, forbidNonWhitelisted y transform, con errores en español por campo. */
export function crearValidationPipe(): ValidationPipe {
  return new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
    stopAtFirstError: true,
    exceptionFactory: (errores) => errorDeValidacion(aplanarErrores(errores)),
  });
}

/**
 * Valida un objeto plano contra una clase DTO con las mismas opciones que el pipe global.
 * Lo usan los pipes que eligen la clase en tiempo de ejecución (inmuebles por `tipo`) y la semilla.
 */
export async function validarDto<T extends object>(clase: ClassConstructor<T>, plano: unknown): Promise<T> {
  const instancia = plainToInstance(clase, plano ?? {});
  const errores = await validate(instancia, { whitelist: true, forbidNonWhitelisted: true, stopAtFirstError: true });
  if (errores.length) throw errorDeValidacion(aplanarErrores(errores));
  return instancia;
}

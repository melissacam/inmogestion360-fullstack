import { Injectable, type PipeTransform } from '@nestjs/common';
import { PATRONES } from '../dominio.js';
import { solicitudInvalida } from '../errores.js';

/** Valida que el parámetro de ruta sea un ObjectId (400 `INVALID_ID` si no lo es). */
@Injectable()
export class ParseObjectIdPipe implements PipeTransform<string, string> {
  transform(valor: string): string {
    if (typeof valor !== 'string' || !PATRONES.objectId.test(valor)) {
      throw solicitudInvalida('Identificador inválido (se espera un ObjectId de 24 caracteres hex)', { valor }, 'INVALID_ID');
    }
    return valor;
  }
}

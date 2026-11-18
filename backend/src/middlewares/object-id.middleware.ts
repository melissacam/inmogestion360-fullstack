import type { RequestParamHandler } from 'express';
import { isValidObjectId } from 'mongoose';
import { HttpError } from '../utils/http-error.js';

/** `router.param('id', validarObjectId)`: rechaza con 400 cualquier :id que no sea un ObjectId. */
export const validarObjectId: RequestParamHandler = (_req, _res, next, value: string, name) => {
  if (!/^[a-f\d]{24}$/i.test(value) || !isValidObjectId(value)) {
    next(new HttpError(400, 'INVALID_ID', `El parámetro "${String(name)}" no es un identificador válido`, { [String(name)]: value }));
    return;
  }
  next();
};

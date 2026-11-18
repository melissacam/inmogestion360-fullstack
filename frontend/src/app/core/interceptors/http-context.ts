import { HttpContextToken } from '@angular/common/http';

/** Marca una petición para que el interceptor NO muestre toast al fallar (el llamador gestiona el error). */
export const SIN_TOAST = new HttpContextToken<boolean>(() => false);

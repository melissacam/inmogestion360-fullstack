import type { ValidatorFn } from '@angular/forms';

/** Política de contraseñas (la misma que valida el servidor): ≥ 12 caracteres, mayúscula, minúscula, número y símbolo. */
export const PASSWORD_MIN = 12;
export const AYUDA_PASSWORD = `Mínimo ${PASSWORD_MIN} caracteres, con mayúscula, minúscula, número y símbolo.`;

export const contrasenaFuerte =
  (etiqueta = 'La contraseña'): ValidatorFn =>
  (c) => {
    const v = String(c.value ?? '');
    if (!v) return null;
    if (v.length < PASSWORD_MIN) return { contrasena: `${etiqueta}: mínimo ${PASSWORD_MIN} caracteres` };
    if (v.length > 72) return { contrasena: `${etiqueta}: máximo 72 caracteres` };
    if (!/[a-z]/.test(v)) return { contrasena: `${etiqueta} debe incluir al menos una minúscula` };
    if (!/[A-Z]/.test(v)) return { contrasena: `${etiqueta} debe incluir al menos una mayúscula` };
    if (!/\d/.test(v)) return { contrasena: `${etiqueta} debe incluir al menos un número` };
    if (!/[^A-Za-z0-9]/.test(v)) return { contrasena: `${etiqueta} debe incluir al menos un símbolo` };
    return null;
  };

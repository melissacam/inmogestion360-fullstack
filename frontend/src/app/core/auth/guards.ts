import { inject } from '@angular/core';
import { Router, type CanActivateFn } from '@angular/router';
import { ToastService } from '../services/toast.service';
import { AuthService } from './auth.service';
import { ETIQUETA_ROL, type Rol } from './sesion';

/**
 * Guarda por rol. Sin sesión → /login?returnUrl=<destino>. Con sesión pero sin el rol → aviso y vuelta
 * a la página de inicio de su rol. (La seguridad real está en el servidor: esto sólo evita pantallas vacías.)
 */
export const rolGuard =
  (...roles: Rol[]): CanActivateFn =>
  (_ruta, estado) => {
    const auth = inject(AuthService);
    const router = inject(Router);
    if (!auth.autenticado()) return router.createUrlTree(['/login'], { queryParams: { returnUrl: estado.url } });
    if (!roles.length || auth.tieneRol(roles)) return true;
    inject(ToastService).warning(`Su rol (${ETIQUETA_ROL[auth.rol()!].toLowerCase()}) no tiene acceso a esa sección.`, 'Acceso restringido');
    return router.parseUrl(auth.inicio());
  };

/** Cualquier usuario autenticado. */
export const autenticadoGuard: CanActivateFn = rolGuard();

/** /login sólo para quien no tiene sesión. */
export const invitadoGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  return auth.autenticado() ? inject(Router).parseUrl(auth.inicio()) : true;
};

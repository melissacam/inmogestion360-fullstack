import { inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router } from '@angular/router';
import { filter, map, startWith } from 'rxjs';
import { NAVEGACION } from './nav-items';

/** Índice del item de navegación activo (o -1), como signal. Debe llamarse en contexto de inyección. */
export function indiceNavActivo() {
  const router = inject(Router);
  return toSignal(
    router.events.pipe(
      filter((e): e is NavigationEnd => e instanceof NavigationEnd),
      map((e) => e.urlAfterRedirects),
      startWith(router.url),
      map((url) => NAVEGACION.findIndex((item) => url === item.ruta || url.startsWith(item.ruta + '/') || url.startsWith(item.ruta + '?'))),
    ),
    { initialValue: -1 },
  );
}

import { computed, inject, type Signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router } from '@angular/router';
import { filter, map, startWith } from 'rxjs';
import type { ItemNavegacion } from './nav-items';

/** Índice del item activo de `items` (o -1), como signal. Debe llamarse en contexto de inyección. */
export function indiceNavActivo(items: Signal<readonly ItemNavegacion[]>) {
  const router = inject(Router);
  const url = toSignal(
    router.events.pipe(
      filter((e): e is NavigationEnd => e instanceof NavigationEnd),
      map((e) => e.urlAfterRedirects),
      startWith(router.url),
    ),
    { initialValue: router.url },
  );
  return computed(() => {
    const u = url();
    return items().findIndex((item) => u === item.ruta || u.startsWith(item.ruta + '/') || u.startsWith(item.ruta + '?'));
  });
}

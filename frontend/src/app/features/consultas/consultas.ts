import { Location } from '@angular/common';
import { ChangeDetectionStrategy, Component, ElementRef, computed, effect, inject, signal, untracked, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { ViewportService } from '../../core/services/viewport.service';
import { TAMANOS_PAGINA } from '../../core/state/catalogo.store';
import { ConsultasStore } from '../../core/state/consultas.store';
import { DatosService } from '../../core/state/datos.service';
import { EmptyState } from '../../shared/ui/empty-state/empty-state';
import { Icon } from '../../shared/ui/icon/icon';
import { PageHeader } from '../../shared/ui/page-header/page-header';
import { Paginacion } from '../../shared/ui/paginacion/paginacion';
import { InmueblesResultados } from '../catalogo/inmuebles-resultados';
import { OrdenVista } from '../catalogo/orden-vista';
import { CasoDetalle } from './caso-detalle';
import { CasosDemo } from './casos';
import { FiltrosGuardados } from './filtros-guardados';
import { PanelFiltros } from './panel-filtros';

const mismosParams = (a: Record<string, string>, b: Record<string, string>) => {
  const ka = Object.keys(a);
  return ka.length === Object.keys(b).length && ka.every((k) => a[k] === b[k]);
};

/**
 * Consultas avanzadas (RF-07). Vista sin lógica de filtrado: todo se calcula en ConsultasStore.
 *
 * URL ⇄ estado: los filtros se reflejan en query params para recargar o compartir la consulta.
 * La escritura usa `Location.replaceState` (no una navegación del router): así cada cambio de
 * filtro no crea una entrada de historial, ni re-ejecuta guards/resolvers, ni lanza una
 * transición de vista. La lectura escucha `queryParamMap` (enlace compartido, recarga, atrás/adelante).
 */
@Component({
  selector: 'app-consultas',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PageHeader, EmptyState, Icon, Paginacion, InmueblesResultados, OrdenVista, CasosDemo, CasoDetalle, PanelFiltros, FiltrosGuardados],
  templateUrl: './consultas.html',
  styleUrl: './consultas.scss',
})
export class Consultas {
  protected readonly store = inject(ConsultasStore);
  protected readonly datos = inject(DatosService);
  protected readonly viewport = inject(ViewportService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly location = inject(Location);

  protected readonly tamanos = TAMANOS_PAGINA;
  protected readonly hojaAbierta = signal(false);
  private readonly hoja = viewChild<ElementRef<HTMLDialogElement>>('hoja');

  protected readonly estadoCarga = computed(() => {
    const inm = this.datos.inmuebles;
    if (inm.cargado()) return 'listo';
    return inm.cargando() ? 'cargando' : 'error';
  });

  constructor() {
    // URL → estado (al entrar con un enlace compartido, al recargar o con atrás/adelante)
    this.route.queryParamMap.pipe(takeUntilDestroyed()).subscribe((pm) => {
      if (!pm.keys.length) {
        // Sin parámetros (p. ej. clic en «Consultas» del menú): se conserva la consulta en curso y se vuelve a escribir.
        this.escribirUrl(this.store.params());
        return;
      }
      const p = Object.fromEntries(pm.keys.map((k) => [k, pm.get(k) ?? '']));
      if (!mismosParams(p, this.store.params())) this.store.desdeParams(p);
    });

    // Estado → URL (sin navegar)
    effect(() => {
      const params = this.store.params();
      untracked(() => this.escribirUrl(params));
    });

    // Hoja inferior (móvil): <dialog> modal
    effect(() => {
      const dlg = this.hoja()?.nativeElement;
      if (!dlg) return;
      if (this.hojaAbierta() && !dlg.open) dlg.showModal();
      else if (!this.hojaAbierta() && dlg.open) dlg.close();
    });
    // Al pasar a escritorio la hoja deja de existir
    effect(() => {
      if (!this.viewport.movil()) untracked(() => this.hojaAbierta.set(false));
    });
  }

  private escribirUrl(params: Record<string, string>): void {
    const url = this.router.serializeUrl(this.router.createUrlTree([], { relativeTo: this.route, queryParams: params }));
    if (this.location.path() !== url) this.location.replaceState(url);
  }

  protected cerrarHoja(e?: Event): void {
    e?.preventDefault();
    this.hojaAbierta.set(false);
  }

  protected fondoHoja(e: MouseEvent): void {
    if (e.target === this.hoja()?.nativeElement) this.cerrarHoja();
  }

  /** Al elegir un caso se lleva su recuadro a la vista (en móvil queda debajo de la botonera). */
  protected alElegirCaso(): void {
    setTimeout(() => {
      const suave = !matchMedia('(prefers-reduced-motion: reduce)').matches;
      document.getElementById('cd-titulo')?.closest('section')?.scrollIntoView({ behavior: suave ? 'smooth' : 'auto', block: 'start' });
    });
  }

  protected cambiarPagina(n: number): void {
    this.store.irAPagina(n);
    const suave = !matchMedia('(prefers-reduced-motion: reduce)').matches;
    document.getElementById('cs-resultados')?.scrollIntoView({ behavior: suave ? 'smooth' : 'auto', block: 'start' });
  }

  protected reintentar(): void {
    void this.datos.cargarTodo(true);
  }
}

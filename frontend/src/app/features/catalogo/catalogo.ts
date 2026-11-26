import { ChangeDetectionStrategy, Component, computed, effect, inject, input, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CatalogoStore, TAMANOS_PAGINA } from '../../core/state/catalogo.store';
import { AuthService } from '../../core/auth/auth.service';
import { DatosService } from '../../core/state/datos.service';
import { EmptyState } from '../../shared/ui/empty-state/empty-state';
import { Icon } from '../../shared/ui/icon/icon';
import { PageHeader } from '../../shared/ui/page-header/page-header';
import { Paginacion } from '../../shared/ui/paginacion/paginacion';
import { SearchBox } from '../../shared/ui/search-box/search-box';
import { InmueblesResultados } from './inmuebles-resultados';
import { OrdenVista } from './orden-vista';

/**
 * Catálogo (RF-03 / RF-05). Vista pura: todo el estado (búsqueda, orden, página,
 * vista) y la lógica de filtrado/orden viven en CatalogoStore.
 */
@Component({
  selector: 'app-catalogo',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, PageHeader, SearchBox, EmptyState, Paginacion, InmueblesResultados, OrdenVista, Icon],
  templateUrl: './catalogo.html',
  styleUrl: './catalogo.scss',
})
export class Catalogo {
  protected readonly datos = inject(DatosService);
  protected readonly auth = inject(AuthService);
  protected readonly cat = inject(CatalogoStore);

  protected readonly tamanos = TAMANOS_PAGINA;
  /** `?favoritos=1` (enlace del corazón de la navbar) activa el filtro «Solo favoritos». */
  readonly favoritos = input<string>();

  constructor() {
    effect(() => {
      if (this.favoritos() === '1') untracked(() => this.cat.fijarSoloFavoritos(true));
    });
  }
  protected readonly subtitulo = computed(() => {
    const n = this.datos.inmuebles.total();
    const c = this.datos.inmuebles.ciudades().length;
    return `${n} ${n === 1 ? 'inmueble' : 'inmuebles'} en ${c} ${c === 1 ? 'ciudad' : 'ciudades'}`;
  });
  /** Aviso de cómo se tratan los que no tienen el precio elegido (regla de orden). */
  protected readonly avisoOrden = computed(() => {
    const n = this.cat.sinPrecioDeOrden();
    const campo = this.cat.orden().campo;
    if (!n || (campo !== 'venta' && campo !== 'alquiler')) return null;
    return campo === 'venta'
      ? `${n} solo en alquiler (sin precio de venta) se muestran al final.`
      : `${n} solo en venta (sin canon de alquiler) se muestran al final.`;
  });
  protected readonly estadoCarga = computed(() => {
    const inm = this.datos.inmuebles;
    if (inm.cargado()) return 'listo';
    return inm.cargando() ? 'cargando' : 'error';
  });

  protected cambiarPagina(n: number): void {
    this.cat.irAPagina(n);
    const suave = !matchMedia('(prefers-reduced-motion: reduce)').matches;
    document.getElementById('resultados')?.scrollIntoView({ behavior: suave ? 'smooth' : 'auto', block: 'start' });
  }

  protected reintentar(): void {
    void this.datos.cargarTodo(true);
  }
}

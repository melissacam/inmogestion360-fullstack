import { CurrencyPipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ETIQUETA_ESTADO, ETIQUETA_MODALIDAD, ETIQUETA_TIPO, TONO_ESTADO } from '../../core/models';
import type { VistaCatalogo } from '../../core/services/preferencias.service';
import { CatalogoStore, OPCIONES_ORDEN, TAMANOS_PAGINA, claveOrden, type CampoOrden } from '../../core/state/catalogo.store';
import { DatosService } from '../../core/state/datos.service';
import { ImgFallback } from '../../shared/directives/img-fallback';
import { ImgAnchoPipe } from '../../shared/pipes/img-ancho.pipe';
import { EmptyState } from '../../shared/ui/empty-state/empty-state';
import { FavoritoBtn } from '../../shared/ui/favorito-btn/favorito-btn';
import { Icon } from '../../shared/ui/icon/icon';
import { PageHeader } from '../../shared/ui/page-header/page-header';
import { Paginacion } from '../../shared/ui/paginacion/paginacion';
import { SearchBox } from '../../shared/ui/search-box/search-box';
import { InmuebleCard } from './inmueble-card';

/**
 * Catálogo (RF-03 / RF-05). Vista pura: todo el estado (búsqueda, orden, página,
 * vista) y la lógica de filtrado/orden viven en CatalogoStore.
 */
@Component({
  selector: 'app-catalogo',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, CurrencyPipe, DecimalPipe, PageHeader, SearchBox, EmptyState, Paginacion, InmuebleCard, FavoritoBtn, ImgFallback, ImgAnchoPipe, Icon],
  templateUrl: './catalogo.html',
  styleUrl: './catalogo.scss',
})
export class Catalogo {
  protected readonly datos = inject(DatosService);
  protected readonly cat = inject(CatalogoStore);

  protected readonly opcionesOrden = OPCIONES_ORDEN.map((o) => ({ clave: claveOrden(o.orden), texto: o.texto }));
  protected readonly tamanos = TAMANOS_PAGINA;
  protected readonly etiquetaTipo = ETIQUETA_TIPO;
  protected readonly etiquetaEstado = ETIQUETA_ESTADO;
  protected readonly etiquetaModalidad = ETIQUETA_MODALIDAD;
  protected readonly tonoEstado = TONO_ESTADO;

  protected readonly vistas: readonly { valor: VistaCatalogo; texto: string; icono: 'grid' | 'list' }[] = [
    { valor: 'tarjetas', texto: 'Tarjetas', icono: 'grid' },
    { valor: 'tabla', texto: 'Tabla', icono: 'list' },
  ];

  protected readonly claveOrdenActual = computed(() => claveOrden(this.cat.orden()));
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

  protected avisoTarjeta(sinValor: boolean): string | null {
    if (!sinValor) return null;
    return this.cat.orden().campo === 'venta' ? 'Sin precio de venta · solo alquiler' : 'Sin canon de alquiler · solo venta';
  }

  /** aria-sort de las cabeceras ordenables de la tabla. */
  protected ariaSort(campo: CampoOrden): 'ascending' | 'descending' | 'none' {
    const o = this.cat.orden();
    return o.campo !== campo ? 'none' : o.dir === 'asc' ? 'ascending' : 'descending';
  }

  protected cambiarPagina(n: number): void {
    this.cat.irAPagina(n);
    const suave = !matchMedia('(prefers-reduced-motion: reduce)').matches;
    document.getElementById('resultados')?.scrollIntoView({ behavior: suave ? 'smooth' : 'auto', block: 'start' });
  }

  protected reintentar(): void {
    void this.datos.cargarTodo(true);
  }
}

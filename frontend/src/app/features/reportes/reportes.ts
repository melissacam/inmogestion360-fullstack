import { CurrencyPipe, DatePipe, DecimalPipe, Location, NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, signal, untracked } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ETIQUETA_TIPO } from '../../core/models';
import { ExportacionService, type ColumnaCsv } from '../../core/services/exportacion.service';
import { ToastService } from '../../core/services/toast.service';
import { ViewportService } from '../../core/services/viewport.service';
import { OPCIONES_ORDEN, claveOrden } from '../../core/state/catalogo.store';
import { ConsultasStore } from '../../core/state/consultas.store';
import { DatosService } from '../../core/state/datos.service';
import { agrupar, filasResumen, totalesDe, type Agrupacion, type FilaResumen } from '../../core/utils/resumen';
import { ComboBusqueda, type OpcionCombo } from '../../shared/ui/combo-busqueda/combo-busqueda';
import { EmptyState } from '../../shared/ui/empty-state/empty-state';
import { Icon } from '../../shared/ui/icon/icon';
import { PageHeader } from '../../shared/ui/page-header/page-header';
import { PanelFiltros } from '../consultas/panel-filtros';

const AGRUPACIONES: readonly { valor: Agrupacion; texto: string }[] = [
  { valor: 'ninguna', texto: 'Sin agrupar' },
  { valor: 'ciudad', texto: 'Por ciudad' },
  { valor: 'tipo', texto: 'Por tipo' },
];

/** Columnas del CSV (mismo contenido que la tabla, más cantón, zona y oficina de llaves). */
const COLUMNAS_CSV: readonly ColumnaCsv<FilaResumen>[] = [
  { titulo: 'Referencia', valor: (f) => f.referencia },
  { titulo: 'Tipo', valor: (f) => f.tipoTexto },
  { titulo: 'Ciudad', valor: (f) => f.ciudad },
  { titulo: 'Cantón', valor: (f) => f.canton },
  { titulo: 'Zona', valor: (f) => f.zona },
  { titulo: 'Modalidad', valor: (f) => f.modalidadTexto },
  { titulo: 'Precio de venta (USD)', valor: (f) => f.precioVenta },
  { titulo: 'Canon mensual (USD)', valor: (f) => f.canon },
  { titulo: 'Superficie (m²)', valor: (f) => f.superficie },
  { titulo: 'Estado', valor: (f) => f.estadoTexto },
  { titulo: 'Oficina responsable', valor: (f) => f.oficina },
  { titulo: 'Oficina de llaves', valor: (f) => f.oficinaLlaves },
];

/**
 * Reportes (RF-09): selector de ficha imprimible y resumen filtrable con totales,
 * subtotales por ciudad o tipo, impresión y exportación CSV/JSON.
 *
 * El resumen REUTILIZA el panel de filtros de Consultas: este componente declara su propio
 * `ConsultasStore` en `providers`, así `<app-panel-filtros>` (que inyecta ConsultasStore)
 * trabaja aquí con una instancia independiente y los filtros de Consultas no se mezclan.
 */
@Component({
  selector: 'app-reportes',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [ConsultasStore],
  imports: [ReactiveFormsModule, RouterLink, NgTemplateOutlet, CurrencyPipe, DatePipe, DecimalPipe, PageHeader, PanelFiltros, ComboBusqueda, EmptyState, Icon],
  templateUrl: './reportes.html',
  styleUrl: './reportes.scss',
})
export class Reportes {
  protected readonly store = inject(ConsultasStore);
  /** El de /consultas (raíz), para «Usar los filtros de Consultas». */
  private readonly consultas = inject(ConsultasStore, { skipSelf: true });
  protected readonly datos = inject(DatosService);
  protected readonly viewport = inject(ViewportService);
  private readonly exportacion = inject(ExportacionService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly location = inject(Location);

  protected readonly agrupaciones = AGRUPACIONES;
  protected readonly opcionesOrden = OPCIONES_ORDEN.map((o) => ({ clave: claveOrden(o.orden), texto: o.texto }));
  protected readonly claveOrden = computed(() => claveOrden(this.store.orden()));
  protected readonly agrupacion = signal<Agrupacion>('ninguna');
  protected readonly ahora = signal(new Date());

  // ── Ficha ──
  protected readonly selectorFicha = new FormControl<string | null>(null);
  /** Como signal: la plantilla OnPush se actualiza también si el valor cambia fuera de un evento del usuario. */
  protected readonly fichaElegida = toSignal(this.selectorFicha.valueChanges, { initialValue: this.selectorFicha.value });
  protected readonly opcionesInmuebles = computed<OpcionCombo[]>(() =>
    this.datos.inmuebles.items().map((i) => ({
      id: i._id,
      titulo: `${i.referencia} · ${ETIQUETA_TIPO[i.tipo]}`,
      detalle: `${i.direccion}, ${i.ciudad}`,
      busqueda: `${i.zona} ${i.canton}`,
    })),
  );

  // ── Resumen (sobre copias: ConsultasStore.resultados ya es un array nuevo) ──
  protected readonly filas = computed(() => filasResumen(this.store.resultados(), this.datos.oficinas.porId()));
  protected readonly totales = computed(() => totalesDe(this.filas()));
  protected readonly grupos = computed(() => {
    const por = this.agrupacion();
    return por === 'ninguna' ? null : agrupar(this.filas(), por);
  });
  protected readonly hayFiltrosEnConsultas = computed(() => this.consultas.hayFiltros());

  constructor() {
    // URL → estado (enlace compartido o recarga): filtros + agrupación
    this.route.queryParamMap.pipe(takeUntilDestroyed()).subscribe((pm) => {
      const p = Object.fromEntries(pm.keys.map((k) => [k, pm.get(k) ?? '']));
      this.store.desdeParams(p);
      const a = p['agrupar'];
      this.agrupacion.set(a === 'ciudad' || a === 'tipo' ? a : 'ninguna');
    });
    // Estado → URL (sin navegar, como en Consultas)
    effect(() => {
      const params: Record<string, string> = { ...this.store.params() };
      if (this.agrupacion() !== 'ninguna') params['agrupar'] = this.agrupacion();
      untracked(() => {
        const url = this.router.serializeUrl(this.router.createUrlTree([], { relativeTo: this.route, queryParams: params }));
        if (this.location.path() !== url) this.location.replaceState(url);
      });
    });
    // La fecha del encabezado impreso se refresca al imprimir (también con Ctrl+P)
    const alImprimir = () => this.ahora.set(new Date());
    window.addEventListener('beforeprint', alImprimir);
    inject(DestroyRef).onDestroy(() => window.removeEventListener('beforeprint', alImprimir));
  }

  protected abrirFicha(): void {
    const id = this.selectorFicha.value;
    if (id) void this.router.navigate(['/reportes/ficha', id]);
  }

  protected ordenar(clave: string): void {
    const o = OPCIONES_ORDEN.find((x) => claveOrden(x.orden) === clave);
    if (o) this.store.ordenar(o.orden);
  }

  protected usarFiltrosDeConsultas(): void {
    this.store.establecer({ filtros: this.consultas.filtros(), orden: this.consultas.orden(), caso: null });
    this.toast.info('Se aplicaron los filtros de Consultas al resumen.');
  }

  protected imprimir(): void {
    this.ahora.set(new Date());
    window.print();
  }

  protected exportarCsv(): void {
    const nombre = this.exportacion.descargarCsv('inmuebles', this.filas(), COLUMNAS_CSV);
    this.toast.success(`${this.filas().length} inmuebles exportados a ${nombre}.`, 'CSV descargado');
  }

  protected exportarJson(): void {
    const nombre = this.exportacion.descargarJson('inmuebles', {
      generadoEn: new Date().toISOString(),
      criterios: this.store.descripcion(),
      filtros: this.store.params(),
      agrupacion: this.agrupacion(),
      totales: this.totales(),
      subtotales: this.grupos()?.map((g) => ({ grupo: g.clave, ...g.totales })) ?? null,
      inmuebles: this.filas(),
    });
    this.toast.success(`${this.filas().length} inmuebles exportados a ${nombre}.`, 'JSON descargado');
  }
}

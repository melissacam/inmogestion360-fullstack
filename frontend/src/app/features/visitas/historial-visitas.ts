import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ESTADOS_VISITA, ETIQUETA_ESTADO, ETIQUETA_ESTADO_VISITA, ETIQUETA_TIPO, TONO_ESTADO, TONO_ESTADO_VISITA } from '../../core/models';
import { RelojService } from '../../core/services/reloj.service';
import { AgendaService, resumirVisitas, type OrdenVisitas, type VisitaVista } from '../../core/state/agenda.service';
import { DatosService } from '../../core/state/datos.service';
import { fechaLocal } from '../../core/utils/agenda';
import { admiteVisitas } from '../../core/utils/inmueble-vista';
import { ImgFallback } from '../../shared/directives/img-fallback';
import { ImgAnchoPipe } from '../../shared/pipes/img-ancho.pipe';
import { ComboBusqueda, type OpcionCombo } from '../../shared/ui/combo-busqueda/combo-busqueda';
import { EmptyState } from '../../shared/ui/empty-state/empty-state';
import { Icon } from '../../shared/ui/icon/icon';
import { VisitasUi } from './visitas-ui.service';

export type TipoHistorial = 'inmueble' | 'cliente';

type ElementoLinea = { tipo: 'visita'; f: VisitaVista } | { tipo: 'hoy' };

/**
 * Historial de visitas de un inmueble o de un cliente (`/visitas/historial/inmueble|cliente?id=…`).
 * Selector con búsqueda + resumen + línea de tiempo cronológica con estado, fecha/hora,
 * la otra parte (cliente o inmueble), comentarios, calificación y cambios de horario.
 * El `id` vive en la URL: los accesos directos (detalle del inmueble, ficha del cliente) enlazan aquí.
 */
@Component({
  selector: 'app-historial-visitas',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, RouterLink, DatePipe, ComboBusqueda, EmptyState, Icon, ImgFallback, ImgAnchoPipe],
  templateUrl: './historial-visitas.html',
  styleUrl: './historial-visitas.scss',
})
export class HistorialVisitas {
  /** Desde `data` de la ruta. */
  readonly tipo = input.required<TipoHistorial>();
  /** Query param `id`. */
  readonly id = input<string>();

  protected readonly datos = inject(DatosService);
  protected readonly ui = inject(VisitasUi);
  private readonly agenda = inject(AgendaService);
  private readonly reloj = inject(RelojService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  protected readonly etiqueta = ETIQUETA_ESTADO_VISITA;
  protected readonly tono = TONO_ESTADO_VISITA;
  protected readonly etiquetaTipo = ETIQUETA_TIPO;
  protected readonly etiquetaEstadoInm = ETIQUETA_ESTADO;
  protected readonly tonoEstadoInm = TONO_ESTADO;
  protected readonly estados = ESTADOS_VISITA;
  protected readonly fechaLocal = fechaLocal;
  protected readonly estrellas = [1, 2, 3, 4, 5];

  protected readonly selector = new FormControl<string | null>(null);
  protected readonly orden = signal<OrdenVisitas>('asc');

  protected readonly esInmueble = computed(() => this.tipo() === 'inmueble');
  protected readonly hoy = computed(() => fechaLocal(this.reloj.ahora().fecha));

  protected readonly opciones = computed<OpcionCombo[]>(() => {
    if (this.esInmueble()) {
      const conteo = new Map<string, number>();
      for (const f of this.agenda.filas()) conteo.set(f.v.inmuebleId, (conteo.get(f.v.inmuebleId) ?? 0) + 1);
      return this.datos.inmuebles.items().map((i) => ({
        id: i._id,
        titulo: `${i.referencia} · ${ETIQUETA_TIPO[i.tipo]}`,
        detalle: `${i.direccion}, ${i.ciudad} · ${conteo.get(i._id) ?? 0} visitas`,
        busqueda: `${i.zona} ${i.canton}`,
      }));
    }
    const conteo = this.datos.visitas.conteoPorCliente();
    return this.datos.clientes.items().map((c) => ({
      id: c._id,
      titulo: `${c.nombres} ${c.apellidos}`,
      detalle: `C.I. ${c.cedula} · ${conteo.get(c._id) ?? 0} visitas`,
      busqueda: `${c.cedula} ${c.email} ${c.telefono}`,
    }));
  });

  /** Inmueble o cliente seleccionado (null si no hay selección o no existe). */
  protected readonly inmueble = computed(() => (this.esInmueble() ? this.datos.inmuebles.buscar(this.id()) : undefined));
  protected readonly cliente = computed(() => (this.esInmueble() ? undefined : this.datos.clientes.buscar(this.id())));
  protected readonly admiteVisitas = computed(() => {
    const i = this.inmueble();
    return this.esInmueble() ? !!i && admiteVisitas(i) : true;
  });
  protected readonly estadoVista = computed<'sin-seleccion' | 'cargando' | 'no-encontrado' | 'ok'>(() => {
    if (!this.id()) return 'sin-seleccion';
    if (this.inmueble() || this.cliente()) return 'ok';
    const store = this.esInmueble() ? this.datos.inmuebles : this.datos.clientes;
    return store.cargado() ? 'no-encontrado' : 'cargando';
  });

  protected readonly visitas = computed(() => this.agenda.historial(this.tipo(), this.id() ?? null));
  protected readonly resumen = computed(() => resumirVisitas(this.visitas()));

  /** Línea de tiempo con un marcador "Hoy" entre lo pasado y lo próximo. */
  protected readonly linea = computed<ElementoLinea[]>(() => {
    const hoy = this.reloj.ahora().fecha;
    const asc = this.visitas();
    const corte = asc.findIndex((f) => f.v.fecha >= hoy);
    const elementos: ElementoLinea[] = asc.map((f) => ({ tipo: 'visita', f }));
    if (asc.length) elementos.splice(corte === -1 ? asc.length : corte, 0, { tipo: 'hoy' });
    return this.orden() === 'asc' ? elementos : elementos.reverse();
  });

  constructor() {
    // URL → selector
    effect(() => {
      const id = this.id() ?? null;
      untracked(() => {
        if (this.selector.value !== id) this.selector.setValue(id, { emitEvent: false });
      });
    });
    // selector → URL (enlace compartible)
    this.selector.valueChanges.pipe(takeUntilDestroyed()).subscribe((id) => {
      void this.router.navigate([], { relativeTo: this.route, queryParams: { id: id || null }, replaceUrl: true });
    });
  }

  protected programar(): void {
    const id = this.id();
    if (!id) return;
    this.ui.programar(this.esInmueble() ? { inmuebleId: id } : { clienteId: id });
  }

  protected iniciales(nombre: string): string {
    return nombre
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase())
      .join('');
  }
}

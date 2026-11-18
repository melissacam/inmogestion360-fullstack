import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ESTADOS_VISITA, ETIQUETA_ESTADO_VISITA, TONO_ESTADO_VISITA, type EstadoVisita } from '../../core/models';
import { RelojService } from '../../core/services/reloj.service';
import { AgendaService, type CriteriosVisitas } from '../../core/state/agenda.service';
import { DatosService } from '../../core/state/datos.service';
import { fechaLocal, sumarDias } from '../../core/utils/agenda';
import { EmptyState } from '../../shared/ui/empty-state/empty-state';
import { Icon } from '../../shared/ui/icon/icon';
import { SearchBox } from '../../shared/ui/search-box/search-box';
import { VisitasUi } from './visitas-ui.service';

type Rango = 'hoy' | 'semana' | 'proximas' | 'pasadas';

/**
 * Lista general de visitas (`/visitas`): filtros por estado (chips con conteo),
 * rango de fechas y texto; tabla en escritorio y tarjetas en móvil.
 * `?nueva=1&inmuebleId=…` (desde el detalle del inmueble) abre el formulario con el inmueble elegido.
 */
@Component({
  selector: 'app-visitas-lista',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, DatePipe, SearchBox, EmptyState, Icon],
  templateUrl: './visitas-lista.html',
  styleUrl: './visitas-lista.scss',
})
export class VisitasLista {
  /** Query params (component input binding). */
  readonly nueva = input<string>();
  readonly inmuebleId = input<string>();
  readonly clienteId = input<string>();

  protected readonly datos = inject(DatosService);
  protected readonly ui = inject(VisitasUi);
  private readonly agenda = inject(AgendaService);
  private readonly reloj = inject(RelojService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  protected readonly estados = ESTADOS_VISITA;
  protected readonly etiqueta = ETIQUETA_ESTADO_VISITA;
  protected readonly tono = TONO_ESTADO_VISITA;
  protected readonly fechaLocal = fechaLocal;
  protected readonly estrellas = [1, 2, 3, 4, 5];

  protected readonly criterios = this.ui.criterios;
  protected readonly filas = computed(() => this.agenda.filtrar(this.criterios()));
  protected readonly conteo = computed(() => this.agenda.conteoPorEstado(this.criterios()));
  protected readonly total = computed(() => this.agenda.filas().length);
  protected readonly hayFiltros = computed(() => {
    const c = this.criterios();
    return !!(c.estados.length || c.desde || c.hasta || c.q);
  });
  protected readonly rangoInvalido = computed(() => {
    const { desde, hasta } = this.criterios();
    return !!desde && !!hasta && desde > hasta;
  });

  /** Atajos de rango de fechas. */
  protected readonly rangos: { id: Rango; texto: string }[] = [
    { id: 'hoy', texto: 'Hoy' },
    { id: 'semana', texto: 'Próximos 7 días' },
    { id: 'proximas', texto: 'Desde hoy' },
    { id: 'pasadas', texto: 'Anteriores' },
  ];
  protected readonly rangoActivo = computed<Rango | null>(() => {
    const { desde, hasta } = this.criterios();
    const hoy = this.reloj.ahora().fecha;
    if (desde === hoy && hasta === hoy) return 'hoy';
    if (desde === hoy && hasta === sumarDias(hoy, 7)) return 'semana';
    if (desde === hoy && !hasta) return 'proximas';
    if (!desde && hasta === sumarDias(hoy, -1)) return 'pasadas';
    return null;
  });

  /** El formulario abierto proviene de `?nueva=1` (la URL se limpia al cerrarlo). */
  private readonly abiertoDesdeUrl = signal(false);

  constructor() {
    // Acceso directo desde el detalle del inmueble (o la ficha del cliente): abrir el formulario precargado.
    effect(() => {
      if (this.nueva() !== '1') return;
      const pre = { inmuebleId: this.inmuebleId() ?? null, clienteId: this.clienteId() ?? null };
      untracked(() => {
        this.ui.programar(pre);
        this.abiertoDesdeUrl.set(true);
      });
    });
    // Al cerrar ese formulario se quitan los parámetros (recargar no lo vuelve a abrir). Se hace al cerrar,
    // y no al abrir, para no lanzar una navegación encima de la transición de vista que aún está en curso.
    effect(() => {
      if (!this.abiertoDesdeUrl() || this.ui.formulario()) return;
      untracked(() => {
        this.abiertoDesdeUrl.set(false);
        void this.router.navigate([], { relativeTo: this.route, queryParams: {}, replaceUrl: true });
      });
    });
  }

  protected fijar<K extends keyof CriteriosVisitas>(campo: K, valor: CriteriosVisitas[K]): void {
    this.criterios.update((c) => ({ ...c, [campo]: valor }));
  }

  protected alternarEstado(e: EstadoVisita): void {
    const actuales = this.criterios().estados;
    this.fijar('estados', actuales.includes(e) ? actuales.filter((x) => x !== e) : [...actuales, e]);
  }

  protected aplicarRango(r: Rango): void {
    const hoy = this.reloj.ahora().fecha;
    if (this.rangoActivo() === r) {
      this.criterios.update((c) => ({ ...c, desde: '', hasta: '' }));
      return;
    }
    const rango: Record<Rango, { desde: string; hasta: string }> = {
      hoy: { desde: hoy, hasta: hoy },
      semana: { desde: hoy, hasta: sumarDias(hoy, 7) },
      proximas: { desde: hoy, hasta: '' },
      pasadas: { desde: '', hasta: sumarDias(hoy, -1) },
    };
    this.criterios.update((c) => ({ ...c, ...rango[r] }));
  }

  protected limpiar(): void {
    this.ui.limpiarFiltros();
  }
}

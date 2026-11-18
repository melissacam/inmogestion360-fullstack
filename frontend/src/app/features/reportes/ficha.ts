import { CurrencyPipe, DatePipe, DecimalPipe, Location } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { Title } from '@angular/platform-browser';
import { Router, RouterLink } from '@angular/router';
import { catchError, map, of, startWith, switchMap } from 'rxjs';
import { InmueblesApi, type FichaInmueble } from '../../core/api/recursos.api';
import { ApiError, ETIQUETA_ESTADO, ETIQUETA_ESTADO_VISITA, ETIQUETA_MODALIDAD, ETIQUETA_TIPO, TONO_ESTADO_VISITA } from '../../core/models';
import { fechaLocal } from '../../core/utils/agenda';
import { caracteristicasDe, equipamientoDe, imagenesDe } from '../../core/utils/inmueble-vista';
import { ImgFallback } from '../../shared/directives/img-fallback';
import { ImgAnchoPipe } from '../../shared/pipes/img-ancho.pipe';
import { EmptyState } from '../../shared/ui/empty-state/empty-state';
import { Icon } from '../../shared/ui/icon/icon';

type Carga = { estado: 'cargando' } | { estado: 'ok'; ficha: FichaInmueble; generada: Date } | { estado: 'no-encontrado' } | { estado: 'error'; mensaje: string };

/** Miniaturas de la galería en la ficha (el resto no cabe en 2 páginas A4). */
const MAX_GALERIA = 4;

/**
 * Ficha imprimible de un inmueble (RF-09, `/reportes/ficha/:id`).
 * Los datos salen de GET /api/inmuebles/:id/ficha (inmueble + propietario + oficinas + visitas).
 * Pensada para papel: con `@media print` (ficha.scss y styles/_print.scss) cabe en ≤ 2 hojas A4,
 * siempre en tema claro, sin navegación ni fondos, y sin cortar bloques, tablas ni imágenes.
 */
@Component({
  selector: 'app-ficha',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, CurrencyPipe, DatePipe, DecimalPipe, EmptyState, Icon, ImgFallback, ImgAnchoPipe],
  templateUrl: './ficha.html',
  styleUrl: './ficha.scss',
})
export class Ficha {
  readonly id = input.required<string>();

  private readonly api = inject(InmueblesApi);
  private readonly titulo = inject(Title);
  private readonly location = inject(Location);
  private readonly router = inject(Router);

  protected readonly etiquetaTipo = ETIQUETA_TIPO;
  protected readonly etiquetaEstado = ETIQUETA_ESTADO;
  protected readonly etiquetaModalidad = ETIQUETA_MODALIDAD;
  protected readonly etiquetaEstadoVisita = ETIQUETA_ESTADO_VISITA;
  protected readonly tonoEstadoVisita = TONO_ESTADO_VISITA;
  protected readonly fechaLocal = fechaLocal;
  protected readonly estrellas = [1, 2, 3, 4, 5];

  private readonly reintentos = signal(0);
  protected readonly carga = signal<Carga>({ estado: 'cargando' });

  protected readonly ficha = computed(() => {
    const c = this.carga();
    return c.estado === 'ok' ? c.ficha : null;
  });
  protected readonly generada = computed(() => {
    const c = this.carga();
    return c.estado === 'ok' ? c.generada : null;
  });
  protected readonly inmueble = computed(() => this.ficha()?.inmueble ?? null);
  protected readonly caracteristicas = computed(() => {
    const i = this.inmueble();
    return i ? caracteristicasDe(i) : [];
  });
  protected readonly equipamiento = computed(() => {
    const i = this.inmueble();
    return i ? equipamientoDe(i) : [];
  });
  protected readonly imagenes = computed(() => {
    const i = this.inmueble();
    return i ? imagenesDe(i) : [];
  });
  protected readonly principal = computed(() => this.imagenes()[0] ?? null);
  protected readonly galeria = computed(() => this.imagenes().slice(1, 1 + MAX_GALERIA));
  protected readonly ocultas = computed(() => Math.max(0, this.imagenes().length - 1 - MAX_GALERIA));
  /** Sin oficina de llaves explícita (o la misma) → las llaves están en la responsable. */
  protected readonly llavesEnResponsable = computed(() => {
    const i = this.inmueble();
    return !i?.oficinaLlavesId || i.oficinaLlavesId === i.oficinaResponsableId;
  });
  protected readonly oficinaLlaves = computed(() => {
    const i = this.inmueble();
    if (!i) return null;
    return this.llavesEnResponsable() ? i.oficinaResponsable : i.oficinaLlaves;
  });
  protected readonly resumenVisitas = computed(() => {
    const r = this.ficha()?.resumen;
    if (!r) return '';
    const partes = Object.entries(r.porEstado).map(([e, n]) => `${n} ${ETIQUETA_ESTADO_VISITA[e as keyof typeof ETIQUETA_ESTADO_VISITA].toLowerCase()}${n === 1 ? '' : 's'}`);
    return [`${r.total} ${r.total === 1 ? 'visita' : 'visitas'}`, ...partes, r.calificacionPromedio ? `calificación media ${r.calificacionPromedio} / 5` : ''].filter(Boolean).join(' · ');
  });

  constructor() {
    toObservable(computed(() => ({ id: this.id(), n: this.reintentos() })))
      .pipe(
        switchMap(({ id }) =>
          this.api.ficha(id).pipe(
            map((ficha): Carga => ({ estado: 'ok', ficha, generada: new Date() })),
            catchError((e: unknown) =>
              of<Carga>(
                e instanceof ApiError && (e.status === 404 || e.status === 400)
                  ? { estado: 'no-encontrado' }
                  : { estado: 'error', mensaje: e instanceof ApiError ? e.message : 'No se pudo cargar la ficha.' },
              ),
            ),
            startWith<Carga>({ estado: 'cargando' }),
          ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe((c) => {
        this.carga.set(c);
        // El título del documento es el nombre por defecto del PDF al «Guardar como PDF».
        if (c.estado === 'ok') this.titulo.setTitle(`Ficha ${c.ficha.inmueble.referencia} · InmoGestión 360`);
        if (c.estado === 'no-encontrado') this.titulo.setTitle('Inmueble no encontrado · InmoGestión 360');
      });
  }

  protected imprimir(): void {
    window.print();
  }

  protected volver(): void {
    // Si se llegó navegando dentro de la app se vuelve atrás; con un enlace directo, a Reportes.
    if (this.router.lastSuccessfulNavigation()?.previousNavigation) this.location.back();
    else void this.router.navigate(['/reportes']);
  }

  protected reintentar(): void {
    this.reintentos.update((n) => n + 1);
  }
}

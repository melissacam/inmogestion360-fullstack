import { CurrencyPipe, DatePipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  ETIQUETA_ESTADO,
  ETIQUETA_ESTADO_VISITA,
  ETIQUETA_MODALIDAD,
  ETIQUETA_TIPO,
  TONO_ESTADO,
  TONO_ESTADO_VISITA,
  type Visita,
} from '../../core/models';
import { AuthService } from '../../core/auth/auth.service';
import { DatosService } from '../../core/state/datos.service';
import { nombreCompleto } from '../../core/state/stores';
import { admiteVisitas, caracteristicasDe, equipamientoDe, imagenesDe } from '../../core/utils/inmueble-vista';
import { ImgFallback } from '../../shared/directives/img-fallback';
import { ImgAnchoPipe } from '../../shared/pipes/img-ancho.pipe';
import { EmptyState } from '../../shared/ui/empty-state/empty-state';
import { FavoritoBtn } from '../../shared/ui/favorito-btn/favorito-btn';
import { Icon } from '../../shared/ui/icon/icon';
import { Lightbox } from '../../shared/ui/lightbox/lightbox';

/** Máximo de miniaturas en el mosaico; el resto se ve en el visor ("+N"). */
const MINIATURAS = 4;

/**
 * Detalle de un inmueble (`/catalogo/:id`). Se alimenta de los stores (no de una
 * petición aparte), así refleja al instante cualquier edición o baja; si el id no
 * existe —o el inmueble se elimina mientras se ve— muestra "Inmueble no encontrado".
 */
@Component({
  selector: 'app-inmueble-detalle',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, CurrencyPipe, DatePipe, DecimalPipe, EmptyState, FavoritoBtn, Icon, ImgFallback, ImgAnchoPipe, Lightbox],
  templateUrl: './inmueble-detalle.html',
  styleUrl: './inmueble-detalle.scss',
})
export class InmuebleDetalle {
  protected readonly datos = inject(DatosService);
  protected readonly auth = inject(AuthService);
  readonly id = input.required<string>();

  protected readonly etiquetaTipo = ETIQUETA_TIPO;
  protected readonly etiquetaEstado = ETIQUETA_ESTADO;
  protected readonly etiquetaModalidad = ETIQUETA_MODALIDAD;
  protected readonly etiquetaEstadoVisita = ETIQUETA_ESTADO_VISITA;
  protected readonly tonoEstado = TONO_ESTADO;
  protected readonly tonoEstadoVisita = TONO_ESTADO_VISITA;
  protected readonly estrellas = [1, 2, 3, 4, 5];

  protected readonly inmueble = computed(() => this.datos.inmuebles.buscar(this.id()));
  protected readonly estado = computed<'cargando' | 'error' | 'no-encontrado' | 'ok'>(() => {
    if (this.inmueble()) return 'ok';
    const inm = this.datos.inmuebles;
    if (inm.cargado()) return 'no-encontrado';
    return inm.cargando() ? 'cargando' : 'error';
  });

  protected readonly propietario = computed(() => this.datos.propietarios.buscar(this.inmueble()?.propietarioId));
  protected readonly oficinaResponsable = computed(() => this.datos.oficinas.buscar(this.inmueble()?.oficinaResponsableId));
  /** Sin oficina de llaves explícita (o la misma) → las llaves están en la responsable. */
  protected readonly llaves = computed(() => {
    const i = this.inmueble();
    if (!i) return null;
    const enResponsable = !i.oficinaLlavesId || i.oficinaLlavesId === i.oficinaResponsableId;
    const oficina = enResponsable ? this.oficinaResponsable() : this.datos.oficinas.buscar(i.oficinaLlavesId);
    return { oficina, enResponsable };
  });

  protected readonly imagenes = computed(() => {
    const i = this.inmueble();
    return i ? imagenesDe(i) : [];
  });
  protected readonly miniaturas = computed(() => this.imagenes().slice(1, 1 + MINIATURAS));
  protected readonly ocultas = computed(() => Math.max(0, this.imagenes().length - 1 - MINIATURAS));
  protected readonly caracteristicas = computed(() => {
    const i = this.inmueble();
    return i ? caracteristicasDe(i) : [];
  });
  protected readonly equipamiento = computed(() => {
    const i = this.inmueble();
    return i ? equipamientoDe(i) : [];
  });
  protected readonly visitas = computed(() => this.datos.visitas.deInmueble(this.id()));
  protected readonly admiteVisitas = computed(() => {
    const i = this.inmueble();
    return !!i && admiteVisitas(i);
  });

  /** Índice de la imagen abierta en el visor (`null` = cerrado). */
  protected readonly visor = signal<number | null>(null);

  protected cliente(v: Visita): string {
    const c = this.datos.clientes.buscar(v.clienteId);
    return c ? nombreCompleto(c) : 'Cliente eliminado';
  }

  protected reintentar(): void {
    void this.datos.cargarTodo(true);
  }
}

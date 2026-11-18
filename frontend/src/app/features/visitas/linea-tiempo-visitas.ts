import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ETIQUETA_ESTADO_VISITA, TONO_ESTADO_VISITA } from '../../core/models';
import { RelojService } from '../../core/services/reloj.service';
import type { OrdenVisitas, VisitaVista } from '../../core/state/agenda.service';
import { DatosService } from '../../core/state/datos.service';
import { fechaLocal } from '../../core/utils/agenda';
import { Icon } from '../../shared/ui/icon/icon';
import { VisitasUi } from './visitas-ui.service';

type ElementoLinea = { tipo: 'visita'; f: VisitaVista } | { tipo: 'hoy' };

/**
 * Línea de tiempo de visitas (Fase 5), reutilizada en el historial y en Consultas (caso 4).
 * Recibe las visitas en orden cronológico ascendente; inserta un marcador «Hoy»
 * y muestra estado, fecha/hora, la otra parte (cliente o inmueble según la perspectiva),
 * observaciones, calificación, motivo de cancelación y cambios de horario.
 * `acciones` muestra los botones de reprogramar/realizada/cancelar (requieren los diálogos de /visitas).
 */
@Component({
  selector: 'app-linea-tiempo-visitas',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, DatePipe, Icon],
  template: `
    <ol class="hv-linea">
      @for (el of linea(); track el.tipo === 'hoy' ? 'hoy' : el.f.v._id) {
        @if (el.tipo === 'hoy') {
          <li class="hv-hoy" aria-label="Hoy">
            <span>Hoy · {{ hoy() | date: 'EEE d MMM' }}</span>
          </li>
        } @else {
          @let f = el.f;
          <li class="hv-item" [class]="'hv-item--' + tono[f.v.estado]">
            <span class="hv-item__nodo" aria-hidden="true"></span>
            <article class="hv-item__card" [attr.aria-label]="'Visita del ' + f.v.fecha + ' a las ' + f.v.hora + ', ' + etiqueta[f.v.estado]">
              <header class="hv-item__head">
                <div class="hv-item__cuando">
                  <strong>{{ fechaLocal(f.v.fecha) | date: "EEEE d 'de' MMMM 'de' y" }}</strong>
                  <span class="num"><app-icon name="clock" /> {{ f.v.hora }}</span>
                </div>
                <span class="badge" [class]="'badge--' + tono[f.v.estado]">{{ etiqueta[f.v.estado] }}</span>
                @if (f.porCerrar) {
                  <span class="badge badge--plain hv-por-cerrar">Por cerrar</span>
                }
              </header>

              <p class="hv-item__quien">
                @if (perspectiva() === 'inmueble') {
                  <app-icon name="user" />
                  @if (f.cliente; as cl) {
                    <a class="link" routerLink="/visitas/historial/cliente" [queryParams]="{ id: cl.id }">{{ cl.nombre }}</a>
                    <span class="muted num">· C.I. {{ cl.cedula }}</span>
                  } @else {
                    Cliente eliminado
                  }
                } @else {
                  <app-icon name="home" />
                  @if (f.inmueble.eliminado) {
                    <strong>{{ f.inmueble.referencia }}</strong> <span class="badge badge--plain">Inmueble eliminado</span>
                  } @else {
                    <a class="link" routerLink="/visitas/historial/inmueble" [queryParams]="{ id: f.inmueble.id }">{{ f.inmueble.referencia }}</a>
                  }
                  <span class="muted">· {{ f.inmueble.direccion }}{{ f.inmueble.ubicacion ? ', ' + f.inmueble.ubicacion : '' }}</span>
                }
              </p>

              @if (f.v.comentario) {
                <blockquote class="hv-item__comentario">
                  <span class="eyebrow">{{ f.v.estado === 'realizada' ? 'Impresión del cliente' : 'Observación' }}</span>
                  <p>“{{ f.v.comentario }}”</p>
                </blockquote>
              }
              @if (f.v.calificacion) {
                <p class="hv-item__estrellas" [attr.aria-label]="'Calificación: ' + f.v.calificacion + ' de 5'">
                  @for (s of estrellas; track s) {
                    <app-icon name="star" [class.is-on]="s <= f.v.calificacion" />
                  }
                </p>
              }
              @if (f.v.motivoCancelacion) {
                <p class="hv-item__motivo"><app-icon name="calendar-x" /> Motivo de cancelación: {{ f.v.motivoCancelacion }}</p>
              }

              @if (f.cambiosHorario.length) {
                <div class="hv-cambios">
                  <span class="eyebrow"><app-icon name="history" /> Cambios de horario</span>
                  <ul>
                    @for (ch of f.cambiosHorario; track ch.cuando) {
                      <li>
                        <span class="num"><s>{{ fechaLocal(ch.de.fecha) | date: 'd MMM' }} {{ ch.de.hora }}</s> → <strong>{{ fechaLocal(ch.a.fecha) | date: 'd MMM' }} {{ ch.a.hora }}</strong></span>
                        <small class="muted">registrado el {{ ch.cuando | date: 'd MMM y, HH:mm' }}{{ ch.motivo ? ' · ' + ch.motivo : '' }}</small>
                      </li>
                    }
                  </ul>
                </div>
              }

              <footer class="hv-item__pie">
                @if (f.registradaEn) {
                  <small class="muted">Registrada el {{ f.registradaEn | date: 'd MMM y' }}</small>
                }
                @if (acciones() && f.activa) {
                  <span class="hv-item__acc">
                    <button type="button" class="btn btn--ghost btn--sm" (click)="ui.reprogramar(f.v._id)" [disabled]="datos.soloLectura()"><app-icon name="calendar-clock" /> Reprogramar</button>
                    <button type="button" class="btn btn--ghost btn--sm" (click)="ui.marcarRealizada(f.v._id)" [disabled]="!f.puedeRealizar || datos.soloLectura()" [title]="f.puedeRealizar ? '' : 'Disponible a partir del ' + f.v.fecha + ' a las ' + f.v.hora"><app-icon name="check-circle" /> Realizada</button>
                    <button type="button" class="btn btn--ghost btn--sm hv-cancelar" (click)="ui.cancelar(f.v._id)" [disabled]="datos.soloLectura()"><app-icon name="calendar-x" /> Cancelar</button>
                  </span>
                }
              </footer>
            </article>
          </li>
        }
      }
    </ol>
  `,
  styleUrl: './linea-tiempo-visitas.scss',
})
export class LineaTiempoVisitas {
  /** Visitas en orden cronológico ascendente. */
  readonly visitas = input.required<readonly VisitaVista[]>();
  /** De quién es el historial: en el de un inmueble se muestra el cliente y viceversa. */
  readonly perspectiva = input.required<'inmueble' | 'cliente'>();
  readonly orden = input<OrdenVisitas>('asc');
  readonly acciones = input(true);

  protected readonly datos = inject(DatosService);
  protected readonly ui = inject(VisitasUi);
  private readonly reloj = inject(RelojService);

  protected readonly etiqueta = ETIQUETA_ESTADO_VISITA;
  protected readonly tono = TONO_ESTADO_VISITA;
  protected readonly fechaLocal = fechaLocal;
  protected readonly estrellas = [1, 2, 3, 4, 5];
  protected readonly hoy = computed(() => fechaLocal(this.reloj.ahora().fecha));

  /** Elementos con un marcador «Hoy» entre lo pasado y lo próximo. */
  protected readonly linea = computed<ElementoLinea[]>(() => {
    const hoy = this.reloj.ahora().fecha;
    const asc = this.visitas();
    const corte = asc.findIndex((f) => f.v.fecha >= hoy);
    const elementos: ElementoLinea[] = asc.map((f) => ({ tipo: 'visita', f }));
    if (asc.length) elementos.splice(corte === -1 ? asc.length : corte, 0, { tipo: 'hoy' });
    return this.orden() === 'asc' ? elementos : elementos.reverse();
  });
}

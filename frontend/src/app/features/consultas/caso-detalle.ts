import { ChangeDetectionStrategy, Component, computed, effect, inject, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ETIQUETA_ESTADO, ETIQUETA_TIPO, TONO_ESTADO, type Oficina } from '../../core/models';
import { AgendaService, resumirVisitas } from '../../core/state/agenda.service';
import { ConsultasStore } from '../../core/state/consultas.store';
import { DatosService } from '../../core/state/datos.service';
import { ComboBusqueda, type OpcionCombo } from '../../shared/ui/combo-busqueda/combo-busqueda';
import { Icon, type NombreIcono } from '../../shared/ui/icon/icon';
import { LineaTiempoVisitas } from '../visitas/linea-tiempo-visitas';
import { CASOS } from './casos';

/**
 * Recuadro del caso de demostración activo: explica en una frase qué criterios aplica
 * y ofrece los controles propios del caso (rango de precio, ciudad, inmueble…).
 * Casos 1–3 → acompañan a los resultados; casos 4–6 → ocupan su lugar.
 */
@Component({
  selector: 'app-caso-detalle',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, RouterLink, ComboBusqueda, Icon, LineaTiempoVisitas],
  template: `
    @if (caso(); as c) {
      <section class="cd" [class]="'cd--' + c.id" aria-labelledby="cd-titulo" aria-live="polite">
        <header class="cd__head">
          <span class="cd__num num" aria-hidden="true">{{ c.id }}</span>
          <div>
            <span class="eyebrow">Caso de demostración {{ c.id }}</span>
            <h2 id="cd-titulo">{{ c.titulo }}</h2>
          </div>
          <button type="button" class="icon-btn cd__cerrar" (click)="store.cerrarCaso()" aria-label="Cerrar el caso de demostración" title="Cerrar"><app-icon name="x" /></button>
        </header>

        <!-- La frase que explica los criterios -->
        <p class="cd__frase"><app-icon name="info" /><span>{{ frase() }}</span></p>

        @switch (c.id) {
          @case (1) {
            <div class="cd__controles">
              <div class="field">
                <label class="field__label" for="cd-pmin">Precio de venta mínimo</label>
                <input id="cd-pmin" class="input num" type="number" min="0" step="5000" [value]="store.filtros().precioMin ?? ''" (input)="numero('precioMin', $event)" />
              </div>
              <div class="field">
                <label class="field__label" for="cd-pmax">Precio de venta máximo</label>
                <input id="cd-pmax" class="input num" type="number" min="0" step="5000" [value]="store.filtros().precioMax ?? ''" (input)="numero('precioMax', $event)" />
              </div>
              <p class="cd__resultado num"><strong>{{ store.total() }}</strong> {{ store.total() === 1 ? 'casa' : 'casas' }}</p>
            </div>
          }
          @case (2) {
            <div class="cd__controles">
              <div class="field">
                <label class="field__label" for="cd-ciudad">Ciudad</label>
                <select id="cd-ciudad" class="select" (change)="store.fijar({ ciudad: $any($event.target).value })">
                  @for (ci of store.ciudadesConVillas(); track ci.valor) {
                    <option [value]="ci.valor" [selected]="ci.valor === store.filtros().ciudad">{{ ci.valor }} ({{ ci.n }} {{ ci.n === 1 ? 'villa' : 'villas' }})</option>
                  }
                </select>
              </div>
              <div class="field">
                <label class="field__label" for="cd-smin">Superficie mínima (m²)</label>
                <input id="cd-smin" class="input num" type="number" min="0" step="10" [value]="store.filtros().supMin ?? ''" (input)="numero('supMin', $event)" />
              </div>
              <p class="cd__resultado num"><strong>{{ store.total() }}</strong> {{ store.total() === 1 ? 'villa' : 'villas' }}</p>
            </div>
            <p class="cd__nota">El equipamiento se ajusta en el panel de filtros («Villas»): deben cumplirse todos los marcados.</p>
          }
          @case (3) {
            <p class="cd__resultado num"><strong>{{ store.total() }}</strong> inmuebles en alquiler, del canon más bajo al más alto.</p>
          }
          @case (4) {
            <div class="field cd__selector">
              <label class="field__label" for="cd-inm">Inmueble</label>
              <app-combo-busqueda inputId="cd-inm" [formControl]="selector" [opciones]="opcionesInmuebles()" etiqueta="Inmuebles" placeholder="Referencia, dirección o ciudad…" />
            </div>
            @if (inmueble(); as i) {
              <div class="cd__resumen">
                <span><strong class="num">{{ resumenVisitas().total }}</strong> visitas</span>
                <span><strong class="num">{{ resumenVisitas().porEstado.realizada }}</strong> realizadas</span>
                <span><strong class="num">{{ visitasConObservacion() }}</strong> con observaciones</span>
                <a class="link" routerLink="/visitas/historial/inmueble" [queryParams]="{ id: i._id }"><app-icon name="history" /> Abrir en Visitas</a>
              </div>
              @if (visitas().length) {
                <app-linea-tiempo-visitas [visitas]="visitas()" perspectiva="inmueble" [acciones]="false" />
              } @else {
                <p class="cd__nota">Este inmueble aún no tiene visitas registradas.</p>
              }
            }
          }
          @case (5) {
            <div class="field cd__selector">
              <label class="field__label" for="cd-inm">Inmueble</label>
              <app-combo-busqueda inputId="cd-inm" [formControl]="selector" [opciones]="opcionesInmuebles()" etiqueta="Inmuebles" placeholder="Referencia, dirección o ciudad…" />
            </div>
            @if (inmueble(); as i) {
              <div class="cd__inm">
                <strong>{{ i.referencia }} · {{ etiquetaTipo[i.tipo] }}</strong>
                <span class="muted">{{ i.direccion }}, {{ i.ciudad }}</span>
                <span class="badge" [class]="'badge--' + tonoEstado[i.estado]">{{ etiquetaEstado[i.estado] }}</span>
              </div>
              <div class="cd__oficinas">
                @for (o of oficinas(); track o.rol) {
                  <article class="cd-of" [class.cd-of--llaves]="o.rol === 'llaves'">
                    <header>
                      <span class="cd-of__icon"><app-icon [name]="o.icono" /></span>
                      <div>
                        <span class="eyebrow">{{ o.titulo }}</span>
                        <h3>{{ o.oficina?.nombre ?? 'Oficina no disponible' }} <span class="muted num">{{ o.oficina?.codigo }}</span></h3>
                      </div>
                    </header>
                    @if (o.oficina; as of) {
                      <p><app-icon name="map-pin" />{{ of.direccion }}, {{ of.ciudad }} (cantón {{ of.canton }})</p>
                      <p><app-icon name="user" />Responsable: {{ of.responsable }}</p>
                      <p><app-icon name="info" /><a class="link num" [href]="'tel:' + of.telefono">{{ of.telefono }}</a> · <a class="link" [href]="'mailto:' + of.email">{{ of.email }}</a></p>
                    }
                  </article>
                }
              </div>
              <p class="callout" [class.callout--warning]="!llavesEnResponsable()" role="status">
                <app-icon [name]="llavesEnResponsable() ? 'check-circle' : 'alert-triangle'" />
                {{
                  llavesEnResponsable()
                    ? 'Las llaves están en la misma oficina responsable del inmueble.'
                    : 'Las llaves están en una oficina distinta de la responsable: recógelas allí antes de la visita.'
                }}
              </p>
            }
          }
          @case (6) {
            <ol class="cd__pasos">
              <li>Mira los valores actuales (abajo) o abre el <a class="link" routerLink="/dashboard">Dashboard</a>.</li>
              <li>
                <strong>Registra, modifica o elimina</strong> algo: un inmueble en
                <a class="link" routerLink="/mantenimiento/inmuebles/nuevo">Mantenimiento</a> (p. ej. marca uno como «vendido») o programa/cancela una visita en
                <a class="link" routerLink="/visitas">Visitas</a>.
              </li>
              <li>Vuelve al Dashboard: los indicadores y gráficos cambian al instante, sin recargar la página.</li>
            </ol>
            <dl class="cd__kpis" aria-label="Valores actuales">
              @for (k of kpis(); track k.etiqueta) {
                <div>
                  <dt>{{ k.etiqueta }}</dt>
                  <dd class="num">{{ k.valor }}</dd>
                </div>
              }
            </dl>
            <a class="btn btn--primary" routerLink="/dashboard"><app-icon name="layout-grid" /> Ir al dashboard</a>
          }
        }
      </section>
    }
  `,
  styleUrl: './caso-detalle.scss',
})
export class CasoDetalle {
  protected readonly store = inject(ConsultasStore);
  private readonly datos = inject(DatosService);
  private readonly agenda = inject(AgendaService);

  protected readonly etiquetaTipo = ETIQUETA_TIPO;
  protected readonly etiquetaEstado = ETIQUETA_ESTADO;
  protected readonly tonoEstado = TONO_ESTADO;

  protected readonly caso = computed(() => CASOS.find((c) => c.id === this.store.caso()) ?? null);
  protected readonly selector = new FormControl<string | null>(null);

  protected readonly inmueble = computed(() => this.datos.inmuebles.buscar(this.store.inmuebleCaso()));
  protected readonly opcionesInmuebles = computed<OpcionCombo[]>(() =>
    this.datos.inmuebles.items().map((i) => ({
      id: i._id,
      titulo: `${i.referencia} · ${ETIQUETA_TIPO[i.tipo]}`,
      detalle: `${i.direccion}, ${i.ciudad}`,
      busqueda: `${i.zona} ${i.canton}`,
    })),
  );

  // Caso 4
  protected readonly visitas = computed(() => this.agenda.historial('inmueble', this.store.inmuebleCaso()));
  protected readonly resumenVisitas = computed(() => resumirVisitas(this.visitas()));
  protected readonly visitasConObservacion = computed(() => this.visitas().filter((f) => f.v.comentario || f.v.motivoCancelacion).length);

  // Caso 5
  protected readonly llavesEnResponsable = computed(() => {
    const i = this.inmueble();
    return !i?.oficinaLlavesId || i.oficinaLlavesId === i.oficinaResponsableId;
  });
  protected readonly oficinas = computed<{ rol: 'responsable' | 'llaves'; titulo: string; icono: NombreIcono; oficina: Oficina | undefined }[]>(() => {
    const i = this.inmueble();
    if (!i) return [];
    const responsable = this.datos.oficinas.buscar(i.oficinaResponsableId);
    const llaves = this.llavesEnResponsable() ? responsable : this.datos.oficinas.buscar(i.oficinaLlavesId);
    return [
      { rol: 'responsable', titulo: 'Oficina responsable', icono: 'building', oficina: responsable },
      { rol: 'llaves', titulo: 'Ubicación de las llaves', icono: 'key', oficina: llaves },
    ];
  });

  // Caso 6: valores en vivo (mismos computed que el dashboard)
  protected readonly kpis = computed(() => {
    const inm = this.datos.inmuebles.items();
    const r = this.agenda.resumen();
    return [
      { etiqueta: 'Total inmuebles', valor: inm.length },
      { etiqueta: 'Disponibles', valor: inm.filter((i) => i.estado === 'disponible').length },
      { etiqueta: 'Visitas próximas', valor: r.proximas },
      { etiqueta: 'Visitas registradas', valor: r.total },
    ];
  });

  /** Frase del recuadro: casos 1–3 describen los filtros vigentes (cambian si el usuario los edita). */
  protected readonly frase = computed(() => {
    const c = this.caso();
    if (!c) return '';
    if (c.id <= 3) return this.store.descripcion();
    const i = this.inmueble();
    if (c.id === 4) return i ? `Todas las visitas de ${i.referencia} en orden cronológico, con su estado, cliente, observaciones, calificación y cambios de horario.` : 'Elige un inmueble para ver todas sus visitas con sus observaciones.';
    if (c.id === 5) return i ? `Oficina responsable de ${i.referencia} y oficina que custodia sus llaves, con el contacto de cada una.` : 'Elige un inmueble para ver su oficina responsable y dónde están sus llaves.';
    return 'Los indicadores del dashboard son computed() sobre los stores: cualquier alta, edición o baja los actualiza al instante.';
  });

  constructor() {
    // store → selector
    effect(() => {
      const id = this.store.inmuebleCaso();
      untracked(() => {
        if (this.selector.value !== id) this.selector.setValue(id, { emitEvent: false });
      });
    });
    // selector → store (y de ahí a la URL)
    this.selector.valueChanges.pipe(takeUntilDestroyed()).subscribe((id) => this.store.elegirInmuebleCaso(id));
  }

  protected numero(campo: 'precioMin' | 'precioMax' | 'supMin', e: Event): void {
    const crudo = (e.target as HTMLInputElement).value.trim();
    const n = crudo === '' ? null : Number(crudo);
    this.store.fijar({ [campo]: n !== null && Number.isFinite(n) && n >= 0 ? n : null });
  }
}

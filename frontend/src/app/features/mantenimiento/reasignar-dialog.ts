import { ChangeDetectionStrategy, Component, ElementRef, computed, effect, inject, signal, viewChild } from '@angular/core';
import { Router } from '@angular/router';
import { ApiError, ETIQUETA_TIPO } from '../../core/models';
import { ToastService } from '../../core/services/toast.service';
import { DatosService } from '../../core/state/datos.service';
import { nombreCompleto } from '../../core/state/stores';
import { Icon } from '../../shared/ui/icon/icon';
import { BajasService, type RelacionOficina } from './bajas.service';

type Relacion = RelacionOficina | 'ambas';

const ETIQUETA_RELACION: Record<RelacionOficina, string> = { responsable: 'Responsable', llaves: 'Custodia de llaves' };

/**
 * Diálogo que aparece cuando el backend rechaza (409) la baja de un propietario
 * u oficina con inmuebles. Muestra cuáles son y ofrece:
 *  - reasignarlos todos a otro propietario/oficina (POST /:id/reasignar) y, si
 *    ya no queda nada asociado, completar la baja;
 *  - o ir a editar cada inmueble por separado.
 */
@Component({
  selector: 'app-reasignar-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  template: `
    <dialog #dlg class="rd" aria-labelledby="rd-titulo" aria-describedby="rd-mensaje" (cancel)="cancelar($event)" (click)="clickFondo($event)">
      @if (solicitud(); as s) {
        <form class="rd__panel" (submit)="reasignar($event)" novalidate>
          <header class="rd__head">
            <div class="rd__icon"><app-icon name="alert-triangle" /></div>
            <div>
              <span class="eyebrow">Conflicto de integridad · 409</span>
              <h2 id="rd-titulo">No se puede eliminar {{ s.origenNombre }}</h2>
            </div>
          </header>

          <p id="rd-mensaje" class="callout callout--danger"><app-icon name="info" />{{ s.mensaje }}</p>

          <section class="rd__section" aria-labelledby="rd-lista">
            <h3 id="rd-lista">Inmuebles asociados <span class="rd__count num">{{ inmuebles().length }}</span></h3>
            <ul class="rd__lista">
              @for (i of inmuebles(); track i._id) {
                <li>
                  <div class="rd__inm">
                    <strong>{{ i.referencia }}</strong>
                    <small>{{ i.descripcion }}</small>
                  </div>
                  <div class="rd__tags">
                    @for (r of i.relacion; track r) {
                      <span class="badge badge--plain badge--accent">{{ etiquetaRelacion[r] }}</span>
                    }
                  </div>
                  <button type="button" class="btn btn--ghost btn--sm" (click)="editar(i._id)" [disabled]="enviando()" [attr.aria-label]="'Editar ' + i.referencia + ' para cambiarlo individualmente'">
                    <app-icon name="pencil" /> Editar
                  </button>
                </li>
              }
            </ul>
          </section>

          <section class="rd__section">
            <h3>Reasignar todos a</h3>
            <div class="field">
              <label class="sr-only" for="rd-destino">{{ s.entidad === 'propietario' ? 'Nuevo propietario' : 'Nueva oficina' }}</label>
              <select id="rd-destino" class="select" [class.is-invalid]="errorDestino()" [value]="destinoId()" (change)="elegirDestino($any($event.target).value)" [disabled]="enviando()">
                <option value="">— Selecciona {{ s.entidad === 'propietario' ? 'un propietario' : 'una oficina' }} —</option>
                @for (d of destinos(); track d.id) {
                  <option [value]="d.id">{{ d.texto }}</option>
                }
              </select>
              @if (errorDestino()) {
                <p class="field__error"><app-icon name="alert-circle" />Elige el destino de la reasignación</p>
              }
            </div>

            @if (s.entidad === 'oficina') {
              <fieldset class="choice-group rd__relacion">
                <legend>Qué relación mover</legend>
                <div class="choice-group__items">
                  @for (r of relaciones; track r.valor) {
                    <label class="choice">
                      <input type="radio" name="rd-relacion" [value]="r.valor" [checked]="relacion() === r.valor" (change)="relacion.set(r.valor)" [disabled]="enviando()" />
                      <app-icon name="check" />{{ r.texto }}
                    </label>
                  }
                </div>
              </fieldset>
            }

            <label class="switch rd__switch" [class.is-disabled]="!puedeEliminarDespues()">
              <input type="checkbox" [checked]="eliminarDespues() && puedeEliminarDespues()" (change)="eliminarDespues.set($any($event.target).checked)" [disabled]="!puedeEliminarDespues() || enviando()" />
              <span>
                Eliminar {{ s.origenNombre }} después de reasignar
                @if (!puedeEliminarDespues()) {
                  <small>Quedarían inmuebles con la otra relación: elige «Ambas» para poder eliminarla.</small>
                }
              </span>
            </label>
          </section>

          @if (errorEnvio(); as err) {
            <p class="callout callout--danger" role="alert"><app-icon name="alert-circle" />{{ err }}</p>
          }

          <div class="rd__actions">
            <button type="button" class="btn" (click)="cerrar()" [disabled]="enviando()">Cancelar</button>
            <button type="submit" class="btn btn--primary" [disabled]="enviando()">
              @if (enviando()) {
                <span class="spinner" aria-hidden="true"></span> Reasignando…
              } @else {
                <app-icon name="arrow-right-left" /> {{ eliminarDespues() && puedeEliminarDespues() ? 'Reasignar y eliminar' : 'Reasignar' }}
              }
            </button>
          </div>
        </form>
      }
    </dialog>
  `,
  styles: `
    @use 'mixins' as *;
    .rd {
      padding: 0;
      border: 0;
      background: transparent;
      width: 100%;
      max-width: min(620px, calc(100vw - 2 * var(--s-4)));
      max-height: calc(100dvh - 2 * var(--s-6));
      overflow: visible;
      color: var(--c-text);
    }
    .rd::backdrop {
      background: var(--scrim);
      -webkit-backdrop-filter: blur(6px);
      backdrop-filter: blur(6px);
    }
    .rd[open] {
      animation: aparecer var(--dur-slow) var(--ease);
    }
    .rd__panel {
      @include glass(var(--r-lg), true);
      display: flex;
      flex-direction: column;
      gap: var(--s-5);
      max-height: calc(100dvh - 2 * var(--s-6));
      overflow-y: auto;
      padding: var(--s-6);
      @include mobile {
        padding: var(--s-5) var(--s-4);
      }
    }
    .rd__head {
      display: flex;
      align-items: center;
      gap: var(--s-4);
      h2 {
        font-size: var(--fs-lg);
        margin-top: 2px;
      }
    }
    .rd__icon {
      display: grid;
      place-items: center;
      flex: none;
      width: 48px;
      height: 48px;
      border-radius: var(--r-pill);
      background: var(--c-danger-bg);
      color: var(--c-danger-text);
      app-icon {
        width: 24px;
        height: 24px;
      }
    }
    .rd__section {
      display: flex;
      flex-direction: column;
      gap: var(--s-3);
      h3 {
        display: flex;
        align-items: center;
        gap: var(--s-2);
        font-size: var(--fs-sm);
        font-weight: 650;
        color: var(--c-text-2);
      }
    }
    .rd__count {
      padding: 0 8px;
      border-radius: var(--r-pill);
      background: var(--c-danger-bg);
      color: var(--c-danger-text);
      font-size: var(--fs-xs);
    }
    .rd__lista {
      list-style: none;
      margin: 0;
      padding: 0;
      max-height: 240px;
      overflow-y: auto;
      border-radius: var(--r-md);
      border: 1px solid var(--c-border);
      background: var(--c-surface);
      li {
        display: flex;
        align-items: center;
        gap: var(--s-3);
        padding: var(--s-3) var(--s-4);
        + li {
          border-top: 1px solid var(--c-border);
        }
      }
    }
    .rd__inm {
      flex: 1;
      min-width: 0;
      strong {
        display: block;
        font-weight: 620;
      }
      small {
        display: block;
        color: var(--c-text-2);
        font-size: var(--fs-xs);
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
    }
    .rd__tags {
      display: flex;
      gap: 4px;
      flex-wrap: wrap;
      justify-content: flex-end;
      @include mobile {
        display: none;
      }
    }
    .rd__switch {
      align-items: flex-start;
      span {
        padding-top: 2px;
      }
      small {
        display: block;
        font-size: var(--fs-xs);
        color: var(--c-warning-text);
      }
      &.is-disabled {
        cursor: not-allowed;
      }
    }
    .rd__actions {
      display: flex;
      justify-content: flex-end;
      gap: var(--s-3);
      @include mobile {
        .btn {
          flex: 1;
        }
      }
    }
    @keyframes aparecer {
      from {
        opacity: 0;
        transform: scale(0.96);
      }
    }
  `,
})
export class ReasignarDialog {
  private readonly bajas = inject(BajasService);
  private readonly datos = inject(DatosService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly dlg = viewChild.required<ElementRef<HTMLDialogElement>>('dlg');

  protected readonly solicitud = this.bajas.reasignacion;
  protected readonly etiquetaRelacion = ETIQUETA_RELACION;
  protected readonly relaciones: { valor: Relacion; texto: string }[] = [
    { valor: 'ambas', texto: 'Ambas' },
    { valor: 'responsable', texto: 'Sólo responsable' },
    { valor: 'llaves', texto: 'Sólo llaves' },
  ];

  protected readonly destinoId = signal('');
  protected readonly relacion = signal<Relacion>('ambas');
  protected readonly eliminarDespues = signal(true);
  protected readonly enviando = signal(false);
  protected readonly intentado = signal(false);
  protected readonly errorEnvio = signal<string | null>(null);

  protected readonly errorDestino = computed(() => this.intentado() && !this.destinoId());

  /** Inmuebles del 409 enriquecidos con tipo y ubicación del store. */
  protected readonly inmuebles = computed(() =>
    (this.solicitud()?.inmuebles ?? []).map((a) => {
      const i = this.datos.inmuebles.buscar(a._id);
      return {
        _id: a._id,
        referencia: a.referencia,
        relacion: a.relacion ?? [],
        descripcion: i ? `${ETIQUETA_TIPO[i.tipo]} · ${i.zona}, ${i.ciudad}` : 'Inmueble',
      };
    }),
  );

  protected readonly destinos = computed(() => {
    const s = this.solicitud();
    if (!s) return [];
    if (s.entidad === 'propietario') {
      return this.datos.propietarios
        .items()
        .filter((p) => p._id !== s.origenId)
        .map((p) => ({ id: p._id, texto: `${nombreCompleto(p)} · ${p.cedula}` }));
    }
    return this.datos.oficinas
      .items()
      .filter((o) => o._id !== s.origenId)
      .map((o) => ({ id: o._id, texto: `${o.codigo} · ${o.nombre} (${o.ciudad})` }));
  });

  /** Para oficinas: sólo se puede borrar si la reasignación cubre todas las relaciones existentes. */
  protected readonly puedeEliminarDespues = computed(() => {
    const s = this.solicitud();
    if (!s || s.entidad === 'propietario' || this.relacion() === 'ambas') return true;
    const otra: RelacionOficina = this.relacion() === 'responsable' ? 'llaves' : 'responsable';
    return !s.inmuebles.some((i) => i.relacion?.includes(otra));
  });

  constructor() {
    effect(() => {
      const dialogo = this.dlg().nativeElement;
      const s = this.solicitud();
      if (s && !dialogo.open) {
        this.reiniciar();
        dialogo.showModal();
      } else if (!s && dialogo.open) {
        dialogo.close();
      }
    });
  }

  protected elegirDestino(id: string): void {
    this.destinoId.set(id);
    this.errorEnvio.set(null);
  }

  protected async reasignar(evento: Event): Promise<void> {
    evento.preventDefault();
    const s = this.solicitud();
    if (!s || this.enviando()) return;
    this.intentado.set(true);
    if (!this.destinoId()) {
      document.getElementById('rd-destino')?.focus();
      return;
    }

    this.enviando.set(true);
    this.errorEnvio.set(null);
    const destino = this.destinos().find((d) => d.id === this.destinoId())?.texto.split(' · ')[0] ?? 'el destino';
    try {
      let movidos: number;
      if (s.entidad === 'propietario') {
        movidos = (await this.datos.propietarios.reasignar(s.origenId, this.destinoId())).reasignados;
      } else {
        const r = await this.datos.oficinas.reasignar(s.origenId, this.destinoId(), this.relacion());
        movidos = Math.max(r.responsableReasignados, r.llavesReasignadas);
      }

      if (this.eliminarDespues() && this.puedeEliminarDespues()) {
        const store = s.entidad === 'propietario' ? this.datos.propietarios : this.datos.oficinas;
        await store.eliminar(s.origenId, { silencioso: true });
        this.toast.success(`${movidos} inmueble(s) reasignado(s) a ${destino}; se eliminó ${s.origenNombre}.`, 'Reasignado y eliminado');
      } else {
        this.toast.success(`${movidos} inmueble(s) reasignado(s) a ${destino}.`, 'Reasignación completada');
      }
      this.bajas.cerrarReasignacion();
    } catch (e) {
      this.errorEnvio.set(e instanceof ApiError ? e.message : 'No se pudo completar la reasignación.');
    } finally {
      this.enviando.set(false);
    }
  }

  protected editar(inmuebleId: string): void {
    this.bajas.cerrarReasignacion();
    void this.router.navigate(['/mantenimiento/inmuebles', inmuebleId, 'editar']);
  }

  protected cerrar(): void {
    if (!this.enviando()) this.bajas.cerrarReasignacion();
  }

  protected cancelar(evento: Event): void {
    evento.preventDefault();
    this.cerrar();
  }

  protected clickFondo(evento: MouseEvent): void {
    if (evento.target === this.dlg().nativeElement) this.cerrar();
  }

  private reiniciar(): void {
    this.destinoId.set('');
    this.relacion.set('ambas');
    this.eliminarDespues.set(true);
    this.intentado.set(false);
    this.errorEnvio.set(null);
  }
}

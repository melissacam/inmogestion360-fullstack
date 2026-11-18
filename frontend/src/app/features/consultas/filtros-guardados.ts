import { ChangeDetectionStrategy, Component, computed, inject, output, signal } from '@angular/core';
import { ConfirmService } from '../../core/services/confirm.service';
import { FiltrosService, MAX_NOMBRE, type FiltroGuardado } from '../../core/services/filtros.service';
import { ToastService } from '../../core/services/toast.service';
import { ConsultasStore } from '../../core/state/consultas.store';
import { aParams, filtrosActivos } from '../../core/utils/consultas';
import { Icon } from '../../shared/ui/icon/icon';

const clave = (g: Pick<FiltroGuardado, 'filtros' | 'orden'>) => JSON.stringify(aParams({ filtros: g.filtros, orden: g.orden, caso: null, inmueble: null }));

/** Consultas guardadas con nombre en localStorage: guardar la actual, aplicar, renombrar y eliminar. */
@Component({
  selector: 'app-filtros-guardados',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  template: `
    <section class="fg" aria-labelledby="fg-t">
      <h3 id="fg-t"><app-icon name="save" /> Consultas guardadas <span class="fg__n num">{{ servicio.guardados().length }}</span></h3>

      <form class="fg-nuevo" (submit)="guardar($event)" novalidate>
        <label class="sr-only" for="fg-nombre">Nombre de la consulta</label>
        <input
          id="fg-nombre"
          class="input"
          [value]="nombre()"
          (input)="escribir($any($event.target).value)"
          [placeholder]="store.hayFiltros() ? 'Nombre, p. ej. «Casas Machala»' : 'Aplica filtros para guardarlos'"
          [attr.maxlength]="maxNombre"
          [disabled]="!store.hayFiltros()"
          [attr.aria-invalid]="!!error() || null"
          aria-describedby="fg-msg"
        />
        <button type="submit" class="btn btn--primary btn--sm" [disabled]="!store.hayFiltros()"><app-icon name="save" /> Guardar</button>
      </form>
      <p id="fg-msg" class="fg__msg" [class.is-error]="!!error()" aria-live="polite">
        {{ error() ?? (yaGuardada() ? 'La consulta actual ya está guardada como «' + yaGuardada()!.nombre + '».' : 'Se guardan en este navegador (localStorage).') }}
      </p>

      <ul class="fg-lista">
        @for (g of servicio.guardados(); track g.id) {
          <li class="fg-item" [class.is-activa]="g.id === yaGuardada()?.id">
            @if (editando() === g.id) {
              <form class="fg-ren" (submit)="confirmarRenombre($event, g)" novalidate>
                <label class="sr-only" [for]="'fg-ren-' + g.id">Nuevo nombre de «{{ g.nombre }}»</label>
                <input [id]="'fg-ren-' + g.id" class="input" [value]="g.nombre" [attr.maxlength]="maxNombre" (input)="errorRen.set(null)" (keydown.escape)="cancelarRenombre($event)" />
                <button type="submit" class="icon-btn" [attr.aria-label]="'Guardar el nombre de ' + g.nombre" title="Guardar"><app-icon name="check" /></button>
                <button type="button" class="icon-btn" (click)="editando.set(null)" aria-label="Cancelar renombrado" title="Cancelar"><app-icon name="x" /></button>
              </form>
              @if (errorRen(); as e) {
                <p class="fg__msg is-error" role="alert">{{ e }}</p>
              }
            } @else {
              <button type="button" class="fg-aplicar" (click)="aplicar(g)" [attr.aria-label]="'Aplicar la consulta ' + g.nombre">
                <strong>{{ g.nombre }}</strong>
                <small>{{ resumen(g) }}</small>
              </button>
              <button type="button" class="icon-btn" (click)="empezarRenombre(g)" [attr.aria-label]="'Renombrar ' + g.nombre" title="Renombrar"><app-icon name="pencil" /></button>
              <button type="button" class="icon-btn icon-btn--danger" (click)="eliminar(g)" [attr.aria-label]="'Eliminar ' + g.nombre" title="Eliminar"><app-icon name="trash" /></button>
            }
          </li>
        } @empty {
          <li class="fg-vacio">Aún no hay consultas guardadas.</li>
        }
      </ul>
    </section>
  `,
  styles: `
    .fg {
      display: flex;
      flex-direction: column;
      gap: var(--s-3);
      h3 {
        display: flex;
        align-items: center;
        gap: 6px;
        font-size: var(--fs-sm);
        app-icon {
          width: 16px;
          height: 16px;
          color: var(--c-text-2);
        }
      }
    }
    .fg__n {
      padding: 0 7px;
      border-radius: var(--r-pill);
      background: var(--c-accent-soft);
      color: var(--c-accent-strong);
      font-size: var(--fs-xs);
    }
    .fg-nuevo,
    .fg-ren {
      display: flex;
      gap: var(--s-2);
      align-items: center;
      .input {
        flex: 1;
        min-width: 0;
        min-height: 36px;
        &[aria-invalid='true'] {
          border-color: var(--c-danger);
        }
      }
    }
    .fg__msg {
      font-size: var(--fs-xs);
      color: var(--c-text-3);
      &.is-error {
        color: var(--c-danger-text);
        font-weight: 550;
      }
    }
    .fg-lista {
      display: flex;
      flex-direction: column;
      gap: 4px;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .fg-item {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 2px;
      padding: 2px;
      border-radius: var(--r-sm);
      border: 1px solid transparent;
      &.is-activa {
        background: var(--c-accent-soft);
        border-color: color-mix(in srgb, var(--c-accent) 40%, transparent);
      }
      .icon-btn {
        width: 32px;
        height: 32px;
        app-icon {
          width: 16px;
          height: 16px;
        }
      }
      .fg-ren {
        flex: 1;
      }
    }
    .fg-aplicar {
      flex: 1;
      min-width: 0;
      padding: 6px 8px;
      border: 0;
      border-radius: 10px;
      background: transparent;
      text-align: left;
      cursor: pointer;
      strong {
        display: block;
        font-size: var(--fs-sm);
        font-weight: 620;
        color: var(--c-text);
      }
      small {
        display: block;
        font-size: var(--fs-xs);
        color: var(--c-text-2);
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      &:hover {
        background: var(--c-surface);
      }
    }
    .fg-vacio {
      padding: var(--s-2);
      font-size: var(--fs-xs);
      color: var(--c-text-3);
    }
  `,
})
export class FiltrosGuardados {
  protected readonly servicio = inject(FiltrosService);
  protected readonly store = inject(ConsultasStore);
  private readonly confirm = inject(ConfirmService);
  private readonly toast = inject(ToastService);
  /** Se aplicó una consulta (en móvil cierra la hoja inferior). */
  readonly aplicada = output<void>();

  protected readonly maxNombre = MAX_NOMBRE;
  protected readonly nombre = signal('');
  protected readonly error = signal<string | null>(null);
  protected readonly editando = signal<string | null>(null);
  protected readonly errorRen = signal<string | null>(null);

  /** Consulta guardada idéntica a la actual (se resalta y evita duplicados). */
  protected readonly yaGuardada = computed(() => {
    const actual = clave({ filtros: this.store.filtros(), orden: this.store.orden() });
    return this.servicio.guardados().find((g) => clave(g) === actual) ?? null;
  });

  protected resumen(g: FiltroGuardado): string {
    const chips = filtrosActivos(g.filtros);
    return chips.length ? chips.map((c) => c.valor).join(' · ') : 'Sin filtros';
  }

  protected escribir(v: string): void {
    this.nombre.set(v);
    this.error.set(null);
  }

  protected guardar(e: Event): void {
    e.preventDefault();
    const error = this.servicio.validarNombre(this.nombre());
    if (error) {
      this.error.set(error);
      document.getElementById('fg-nombre')?.focus();
      return;
    }
    const g = this.servicio.guardar(this.nombre(), this.store.filtros(), this.store.orden());
    this.nombre.set('');
    this.toast.success(`Consulta «${g.nombre}» guardada.`, 'Filtros guardados');
  }

  protected aplicar(g: FiltroGuardado): void {
    this.store.establecer({ filtros: g.filtros, orden: g.orden, caso: null });
    this.toast.info(`Se aplicó «${g.nombre}».`);
    this.aplicada.emit();
  }

  protected empezarRenombre(g: FiltroGuardado): void {
    this.errorRen.set(null);
    this.editando.set(g.id);
    setTimeout(() => (document.getElementById('fg-ren-' + g.id) as HTMLInputElement | null)?.select());
  }

  protected confirmarRenombre(e: Event, g: FiltroGuardado): void {
    e.preventDefault();
    const input = document.getElementById('fg-ren-' + g.id) as HTMLInputElement;
    const error = this.servicio.validarNombre(input.value, g.id);
    if (error) {
      this.errorRen.set(error);
      return;
    }
    this.servicio.renombrar(g.id, input.value);
    this.editando.set(null);
  }

  protected cancelarRenombre(e: Event): void {
    e.preventDefault();
    e.stopPropagation(); // dentro de la hoja inferior, Esc no debe cerrarla
    this.editando.set(null);
  }

  protected async eliminar(g: FiltroGuardado): Promise<void> {
    const ok = await this.confirm.preguntar({
      titulo: `¿Eliminar «${g.nombre}»?`,
      mensaje: 'La consulta guardada se borrará de este navegador. Los inmuebles no se ven afectados.',
      confirmar: 'Eliminar',
      tono: 'danger',
    });
    if (!ok) return;
    this.servicio.eliminar(g.id);
    this.toast.success(`Se eliminó «${g.nombre}».`);
  }
}

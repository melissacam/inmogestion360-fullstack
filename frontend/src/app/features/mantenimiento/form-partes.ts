import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DatosService } from '../../core/state/datos.service';
import { EmptyState } from '../../shared/ui/empty-state/empty-state';
import { Icon, type NombreIcono } from '../../shared/ui/icon/icon';

/** Cabecera del formulario: volver al listado, título y estado (alta / edición). */
@Component({
  selector: 'app-form-cabecera',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Icon],
  template: `
    <div class="form-head">
      <a class="icon-btn" [routerLink]="volver()" aria-label="Volver al listado" title="Volver al listado"><app-icon name="arrow-left" /></a>
      <h2>{{ titulo() }}</h2>
      <span class="badge" [class.badge--info]="edicion()" [class.badge--success]="!edicion()">{{ edicion() ? 'Edición' : 'Alta' }}</span>
      <ng-content />
    </div>
    @if (datos.soloLectura()) {
      <p class="callout callout--warning" role="status">
        <app-icon name="wifi-off" /> Sin conexión con el servidor: el formulario está en modo solo lectura y no se puede guardar.
      </p>
    }
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      gap: var(--s-4);
    }
  `,
})
export class FormCabecera {
  protected readonly datos = inject(DatosService);
  readonly titulo = input.required<string>();
  readonly edicion = input(false);
  readonly volver = input.required<string>();
}

/** Barra de acciones fija (glass): Cancelar + Guardar con estado "Guardando…". */
@Component({
  selector: 'app-form-acciones',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Icon],
  host: { class: 'form-actions' },
  template: `
    <span class="form-actions__info">
      @if (errores() > 0) {
        <span class="err">{{ errores() }} {{ errores() === 1 ? 'campo por revisar' : 'campos por revisar' }}</span>
      } @else {
        Los campos con <span class="req">*</span> son obligatorios
      }
    </span>
    <a class="btn" [routerLink]="volver()">Cancelar</a>
    <button type="submit" class="btn btn--primary" [disabled]="enviando() || datos.soloLectura()" [attr.aria-busy]="enviando()">
      @if (enviando()) {
        <span class="spinner" aria-hidden="true"></span> Guardando…
      } @else {
        <app-icon name="save" /> {{ edicion() ? 'Guardar cambios' : 'Registrar' }}
      }
    </button>
  `,
  styles: `
    .req {
      color: var(--c-danger-text);
    }
    .err {
      color: var(--c-danger-text);
      font-weight: 600;
    }
  `,
})
export class FormAcciones {
  protected readonly datos = inject(DatosService);
  readonly enviando = input(false);
  readonly edicion = input(false);
  readonly volver = input.required<string>();
  /** Errores visibles (sólo tras el primer intento de guardar). */
  readonly errores = input(0);
}

/** Estado "registro no encontrado" para `/:id/editar` con un id inexistente. */
@Component({
  selector: 'app-form-no-encontrado',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, EmptyState, Icon],
  template: `
    <div class="form-card">
      <app-empty-state [icono]="icono()" [titulo]="'No encontramos ese ' + entidad()" mensaje="Puede que se haya eliminado o que el enlace no sea correcto.">
        <a class="btn btn--primary" [routerLink]="volver()"><app-icon name="arrow-left" /> Volver al listado</a>
      </app-empty-state>
    </div>
  `,
})
export class FormNoEncontrado {
  readonly entidad = input.required<string>();
  readonly volver = input.required<string>();
  readonly icono = input<NombreIcono>('search');
}

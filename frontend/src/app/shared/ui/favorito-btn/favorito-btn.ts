import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { FavoritosService } from '../../../core/services/favoritos.service';
import { Icon } from '../icon/icon';

/** Botón corazón (toggle) para marcar un inmueble como favorito; persiste en localStorage. */
@Component({
  selector: 'app-favorito-btn',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  template: `
    <button
      type="button"
      class="fav"
      [class.is-on]="activo()"
      [class.fav--glass]="variante() === 'glass'"
      [attr.aria-pressed]="activo()"
      [attr.aria-label]="(activo() ? 'Quitar de favoritos: ' : 'Añadir a favoritos: ') + referencia()"
      [title]="activo() ? 'Quitar de favoritos' : 'Añadir a favoritos'"
      (click)="alternar($event)"
    >
      <app-icon name="heart" />
    </button>
  `,
  styles: `
    :host {
      display: inline-flex;
    }
    .fav {
      display: grid;
      place-items: center;
      width: 38px;
      height: 38px;
      border-radius: 50%;
      border: 1px solid var(--c-border);
      background: var(--c-surface);
      color: var(--c-text-2);
      transition:
        transform var(--dur) var(--ease),
        color var(--dur) var(--ease),
        background-color var(--dur) var(--ease);
      app-icon {
        width: 18px;
        height: 18px;
      }
      &:hover {
        color: var(--c-danger-text);
      }
      &:active {
        transform: scale(0.9);
      }
      &.is-on {
        color: var(--c-danger);
        app-icon ::ng-deep svg {
          fill: currentColor;
        }
      }
    }
    .fav--glass {
      border-color: rgba(255, 255, 255, 0.55);
      background: rgba(255, 255, 255, 0.72);
      -webkit-backdrop-filter: blur(14px) saturate(180%);
      backdrop-filter: blur(14px) saturate(180%);
      color: #3a3a3c;
      box-shadow: 0 2px 10px rgba(0, 0, 0, 0.12);
      &.is-on {
        color: #d05c5c;
      }
    }
  `,
})
export class FavoritoBtn {
  private readonly favoritos = inject(FavoritosService);
  readonly inmuebleId = input.required<string>();
  readonly referencia = input('');
  readonly variante = input<'plano' | 'glass'>('plano');

  protected readonly activo = computed(() => this.favoritos.es(this.inmuebleId()));

  protected alternar(e: Event): void {
    e.preventDefault();
    e.stopPropagation();
    this.favoritos.alternar(this.inmuebleId());
  }
}

import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { Icon, type NombreIcono } from '../icon/icon';

/** Estado vacío con ilustración suave, título, texto y acciones proyectadas. */
@Component({
  selector: 'app-empty-state',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  template: `
    <div class="es" role="status">
      <div class="es__art" aria-hidden="true">
        <span class="es__ring"></span>
        <span class="es__ring es__ring--2"></span>
        <div class="es__icon"><app-icon [name]="icono()" /></div>
      </div>
      <h2>{{ titulo() }}</h2>
      @if (mensaje()) {
        <p class="muted">{{ mensaje() }}</p>
      }
      <div class="es__actions"><ng-content /></div>
    </div>
  `,
  styles: `
    .es {
      display: flex;
      flex-direction: column;
      align-items: center;
      text-align: center;
      gap: var(--s-2);
      padding: var(--s-12) var(--s-6);
    }
    .es__art {
      position: relative;
      display: grid;
      place-items: center;
      width: 112px;
      height: 112px;
      margin-bottom: var(--s-4);
    }
    .es__ring {
      position: absolute;
      inset: 0;
      border-radius: 50%;
      background: radial-gradient(circle, var(--c-accent-soft) 0%, transparent 70%);
    }
    .es__ring--2 {
      inset: 18px;
      background: color-mix(in srgb, var(--c-lavender) 22%, transparent);
    }
    .es__icon {
      position: relative;
      display: grid;
      place-items: center;
      width: 56px;
      height: 56px;
      border-radius: 18px;
      background: var(--c-surface);
      box-shadow: var(--shadow-md);
      color: var(--c-accent-strong);
    }
    .es__icon app-icon {
      width: 26px;
      height: 26px;
    }
    h2 {
      font-size: var(--fs-lg);
    }
    p {
      max-width: 42ch;
    }
    .es__actions {
      display: flex;
      gap: var(--s-2);
      margin-top: var(--s-4);
    }
    .es__actions:empty {
      display: none;
    }
  `,
})
export class EmptyState {
  readonly titulo = input.required<string>();
  readonly mensaje = input<string>();
  readonly icono = input<NombreIcono>('search');
}

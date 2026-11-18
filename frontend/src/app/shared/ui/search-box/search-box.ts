import { ChangeDetectionStrategy, Component, DestroyRef, inject, input, model } from '@angular/core';
import { Icon } from '../icon/icon';

/**
 * Campo de búsqueda con debounce: `valor` (model) sólo se actualiza cuando el
 * usuario deja de escribir `espera` ms. Botón para limpiar y Esc para borrar.
 */
@Component({
  selector: 'app-search-box',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  template: `
    <div class="sb">
      <app-icon name="search" class="sb__icon" />
      <input
        #campo
        class="sb__input"
        type="search"
        [id]="inputId()"
        [attr.aria-label]="etiqueta()"
        [placeholder]="placeholder()"
        [value]="valor()"
        (input)="escribir(campo.value)"
        (keydown.escape)="limpiar(campo)"
        autocomplete="off"
        spellcheck="false"
      />
      @if (valor()) {
        <button type="button" class="sb__clear" aria-label="Limpiar búsqueda" (click)="limpiar(campo)"><app-icon name="x" /></button>
      }
    </div>
  `,
  styles: `
    :host {
      display: block;
      flex: 1 1 280px;
      max-width: 480px;
    }
    .sb {
      position: relative;
    }
    .sb__icon {
      position: absolute;
      left: 14px;
      top: 50%;
      translate: 0 -50%;
      width: 18px;
      height: 18px;
      color: var(--c-text-3);
      pointer-events: none;
    }
    .sb__input {
      width: 100%;
      height: 42px;
      padding: 0 40px 0 42px;
      border-radius: var(--r-pill);
      border: 1px solid var(--c-border-strong);
      background: var(--c-surface);
      color: var(--c-text);
      font-size: var(--fs-base);
      transition: border-color var(--dur) var(--ease), box-shadow var(--dur) var(--ease);
    }
    .sb__input::-webkit-search-cancel-button {
      display: none;
    }
    .sb__input:focus {
      outline: none;
      border-color: var(--c-accent);
      box-shadow: 0 0 0 4px var(--c-accent-soft);
    }
    .sb__clear {
      position: absolute;
      right: 6px;
      top: 50%;
      translate: 0 -50%;
      display: grid;
      place-items: center;
      width: 30px;
      height: 30px;
      border: 0;
      border-radius: 50%;
      background: var(--c-surface-sunken);
      color: var(--c-text-2);
    }
    .sb__clear app-icon {
      width: 14px;
      height: 14px;
    }
  `,
})
export class SearchBox {
  readonly valor = model('');
  readonly placeholder = input('Buscar…');
  readonly etiqueta = input('Buscar');
  readonly inputId = input('busqueda');
  readonly espera = input(250);

  private temporizador: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    inject(DestroyRef).onDestroy(() => clearTimeout(this.temporizador));
  }

  protected escribir(texto: string): void {
    clearTimeout(this.temporizador);
    this.temporizador = setTimeout(() => this.valor.set(texto), this.espera());
  }

  protected limpiar(campo: HTMLInputElement): void {
    clearTimeout(this.temporizador);
    campo.value = '';
    this.valor.set('');
    campo.focus();
  }
}

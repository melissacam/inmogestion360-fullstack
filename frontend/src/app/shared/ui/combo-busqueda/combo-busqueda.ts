import { ChangeDetectionStrategy, Component, computed, effect, forwardRef, input, signal, untracked } from '@angular/core';
import { NG_VALUE_ACCESSOR, type ControlValueAccessor } from '@angular/forms';
import { normalizar, terminos } from '../../../core/utils/texto';
import { Icon } from '../icon/icon';

/** Opción del combo: `busqueda` añade texto en el que buscar (cédula, dirección…). */
export interface OpcionCombo {
  readonly id: string;
  readonly titulo: string;
  readonly detalle?: string;
  readonly busqueda?: string;
  /** Visible pero no seleccionable (p. ej. inmueble vendido); `nota` explica por qué. */
  readonly deshabilitada?: boolean;
  readonly nota?: string;
}

const MAX_RESULTADOS = 8;

/**
 * Selector con búsqueda (patrón ARIA "combobox" + "listbox"):
 * escribe para filtrar (todas las palabras, sin tildes), ↑/↓ para moverse, Enter
 * para elegir, Esc para cerrar. Es un ControlValueAccessor: su valor es el `id`
 * de la opción (o null), así que se usa con `formControlName` / `[formControl]`.
 */
@Component({
  selector: 'app-combo-busqueda',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => ComboBusqueda), multi: true }],
  template: `
    <div class="cb" [class.is-open]="abierto()" [class.is-selected]="!!seleccion()">
      <app-icon [name]="seleccion() ? 'check-circle' : 'search'" class="cb__icon" />
      <input
        #campo
        class="input cb__input"
        type="text"
        role="combobox"
        aria-autocomplete="list"
        [id]="inputId()"
        [attr.aria-expanded]="abierto()"
        [attr.aria-controls]="idLista()"
        [attr.aria-activedescendant]="abierto() && activa() >= 0 ? idOpcion(activa()) : null"
        [value]="texto()"
        [placeholder]="placeholder()"
        [disabled]="deshabilitado()"
        (input)="escribir(campo.value)"
        (focus)="abrir()"
        (click)="abrir()"
        (blur)="alSalir()"
        (keydown)="tecla($event)"
        autocomplete="off"
        spellcheck="false"
      />
      @if (seleccion() && !deshabilitado()) {
        <button type="button" class="cb__clear" (mousedown)="$event.preventDefault()" (click)="limpiar(campo)" [attr.aria-label]="'Quitar ' + seleccion()!.titulo">
          <app-icon name="x" />
        </button>
      }
      @if (abierto()) {
        <ul class="cb__lista" role="listbox" [id]="idLista()" [attr.aria-label]="etiqueta()">
          @for (o of resultados(); track o.id; let n = $index) {
            <li
              role="option"
              [id]="idOpcion(n)"
              [attr.aria-selected]="o.id === valor()"
              [attr.aria-disabled]="o.deshabilitada || null"
              [class.is-active]="n === activa()"
              [class.is-disabled]="o.deshabilitada"
              (mousedown)="$event.preventDefault()"
              (click)="elegir(o)"
              (mouseenter)="activa.set(n)"
            >
              <span class="cb__txt">
                <strong>{{ o.titulo }}</strong>
                @if (o.detalle) {
                  <small>{{ o.detalle }}</small>
                }
              </span>
              @if (o.nota) {
                <em class="cb__nota">{{ o.nota }}</em>
              } @else if (o.id === valor()) {
                <app-icon name="check" class="cb__check" />
              }
            </li>
          } @empty {
            <li class="cb__vacio" role="presentation">Sin coincidencias para «{{ consulta() }}»</li>
          }
          @if (ocultos() > 0) {
            <li class="cb__mas" role="presentation">+{{ ocultos() }} más · sigue escribiendo para afinar</li>
          }
        </ul>
      }
    </div>
  `,
  styles: `
    :host {
      display: block;
    }
    .cb {
      position: relative;
    }
    .cb__icon {
      position: absolute;
      left: 13px;
      top: 21px;
      translate: 0 -50%;
      width: 17px;
      height: 17px;
      color: var(--c-text-3);
      pointer-events: none;
    }
    .cb.is-selected .cb__icon {
      color: var(--c-success);
    }
    .cb__input {
      padding-left: 40px;
      padding-right: 40px;
      text-overflow: ellipsis;
    }
    .cb.is-selected .cb__input {
      font-weight: 560;
    }
    .cb__clear {
      position: absolute;
      right: 6px;
      top: 21px;
      translate: 0 -50%;
      display: grid;
      place-items: center;
      width: 30px;
      height: 30px;
      border: 0;
      border-radius: var(--r-pill);
      background: transparent;
      color: var(--c-text-3);
      app-icon {
        width: 16px;
        height: 16px;
      }
      &:hover {
        background: var(--c-accent-soft);
        color: var(--c-text);
      }
    }
    .cb__lista {
      position: absolute;
      z-index: 30;
      top: calc(100% + 6px);
      left: 0;
      right: 0;
      max-height: 300px;
      overflow-y: auto;
      margin: 0;
      padding: 6px;
      list-style: none;
      border-radius: var(--r-md);
      border: 1px solid var(--c-border);
      background: var(--c-surface);
      box-shadow: var(--shadow-lg);
      overscroll-behavior: contain;
    }
    li[role='option'] {
      display: flex;
      align-items: center;
      gap: var(--s-3);
      padding: 8px 10px;
      border-radius: 10px;
      cursor: pointer;
      &.is-active {
        background: var(--c-accent-soft);
      }
      &[aria-selected='true'] strong {
        color: var(--c-accent-strong);
      }
      &.is-disabled {
        cursor: not-allowed;
        opacity: 0.6;
      }
    }
    .cb__txt {
      flex: 1;
      min-width: 0;
      strong {
        display: block;
        font-size: var(--fs-sm);
        font-weight: 620;
      }
      small {
        display: block;
        font-size: var(--fs-xs);
        color: var(--c-text-2);
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
    }
    .cb__nota {
      flex: none;
      font-size: 11px;
      font-style: normal;
      font-weight: 600;
      color: var(--c-danger-text);
    }
    .cb__check {
      width: 16px;
      height: 16px;
      color: var(--c-accent-strong);
    }
    .cb__vacio,
    .cb__mas {
      padding: 10px;
      font-size: var(--fs-xs);
      color: var(--c-text-3);
    }
  `,
})
export class ComboBusqueda implements ControlValueAccessor {
  readonly opciones = input.required<readonly OpcionCombo[]>();
  readonly inputId = input.required<string>();
  /** Nombre accesible de la lista desplegable. */
  readonly etiqueta = input('Opciones');
  readonly placeholder = input('Escribe para buscar…');

  protected readonly valor = signal<string | null>(null);
  protected readonly consulta = signal('');
  /** El usuario está escribiendo: se muestra su texto en lugar del de la selección. */
  private readonly editando = signal(false);
  protected readonly abierto = signal(false);
  protected readonly activa = signal(-1);
  protected readonly deshabilitado = signal(false);

  /** Enter pulsado mientras las opciones aún se cargan desde la API: se elige la primera coincidencia al llegar. */
  private readonly enterPendiente = signal(false);

  private onChange: (v: string | null) => void = () => undefined;
  private onTouched: () => void = () => undefined;

  protected readonly idLista = computed(() => `${this.inputId()}-lista`);
  protected idOpcion(n: number) {
    return `${this.inputId()}-op-${n}`;
  }

  protected readonly seleccion = computed(() => this.opciones().find((o) => o.id === this.valor()) ?? null);
  protected readonly texto = computed(() => (this.editando() ? this.consulta() : (this.seleccion()?.titulo ?? '')));

  private readonly indice = computed(() => this.opciones().map((o) => [o, normalizar(`${o.titulo} ${o.detalle ?? ''} ${o.busqueda ?? ''}`)] as const));
  private readonly coincidencias = computed(() => {
    const palabras = this.editando() ? terminos(this.consulta()) : [];
    return this.indice()
      .filter(([, t]) => palabras.every((p) => t.includes(p)))
      .map(([o]) => o);
  });
  protected readonly resultados = computed(() => this.coincidencias().slice(0, MAX_RESULTADOS));
  protected readonly ocultos = computed(() => this.coincidencias().length - this.resultados().length);

  constructor() {
    effect(() => {
      const r = this.resultados();
      if (!this.enterPendiente() || !this.opciones().length) return;
      untracked(() => {
        this.enterPendiente.set(false);
        const o = r.find((x) => !x.deshabilitada);
        if (o) this.elegir(o);
      });
    });
  }

  // ── ControlValueAccessor ──
  writeValue(v: string | null): void {
    this.valor.set(v ?? null);
    this.editando.set(false);
  }
  registerOnChange(fn: (v: string | null) => void): void {
    this.onChange = fn;
  }
  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }
  setDisabledState(d: boolean): void {
    this.deshabilitado.set(d);
  }

  // ── Interacción ──
  protected abrir(): void {
    if (this.deshabilitado() || this.abierto()) return;
    this.abierto.set(true);
    this.activa.set(Math.max(0, this.resultados().findIndex((o) => o.id === this.valor())));
  }

  protected escribir(texto: string): void {
    this.enterPendiente.set(false);
    this.editando.set(true);
    this.consulta.set(texto);
    this.abierto.set(true);
    this.activa.set(this.resultados().length ? 0 : -1);
    if (this.valor() !== null) this.fijar(null);
  }

  protected elegir(o: OpcionCombo): void {
    if (o.deshabilitada) return;
    this.fijar(o.id);
    this.editando.set(false);
    this.consulta.set('');
    this.abierto.set(false);
    this.onTouched();
  }

  protected limpiar(campo: HTMLInputElement): void {
    this.fijar(null);
    this.editando.set(true);
    this.consulta.set('');
    campo.focus();
    this.abierto.set(true);
  }

  protected alSalir(): void {
    this.enterPendiente.set(false);
    this.abierto.set(false);
    this.editando.set(false);
    this.consulta.set('');
    this.onTouched();
  }

  protected tecla(e: KeyboardEvent): void {
    const n = this.resultados().length;
    switch (e.key) {
      case 'ArrowDown':
      case 'ArrowUp': {
        e.preventDefault();
        if (!this.abierto()) return this.abrir();
        if (!n) return;
        const paso = e.key === 'ArrowDown' ? 1 : -1;
        this.activa.set((this.activa() + paso + n) % n);
        document.getElementById(this.idOpcion(this.activa()))?.scrollIntoView({ block: 'nearest' });
        return;
      }
      case 'Enter': {
        if (!this.abierto()) return;
        e.preventDefault(); // no enviar el formulario
        // Si se escribió antes de que llegaran las opciones (carga asíncrona desde la API),
        // no hay opción activa: Enter elige la primera coincidencia.
        const i = this.activa() >= 0 && this.activa() < n ? this.activa() : 0;
        const o = this.resultados()[i];
        if (o) this.elegir(o);
        else if (!this.opciones().length) this.enterPendiente.set(true);
        return;
      }
      case 'Escape':
        if (this.abierto()) {
          e.preventDefault(); // cierra la lista, no el diálogo que la contiene
          e.stopPropagation();
          this.abierto.set(false);
        }
        return;
      case 'Tab':
        this.abierto.set(false);
        return;
    }
  }

  private fijar(id: string | null): void {
    this.valor.set(id);
    this.onChange(id);
  }
}

import { ChangeDetectionStrategy, Component, DestroyRef, Injectable, computed, effect, inject, input, signal, untracked } from '@angular/core';

/** Último valor mostrado de cada número con `memoria` (sobrevive a salir y volver al dashboard). */
@Injectable({ providedIn: 'root' })
export class MemoriaNumeros {
  readonly valores = new Map<string, number>();
}

const DURACION_MS = 700;
const formato = new Intl.NumberFormat('es-EC');

/**
 * Número que, al cambiar, cuenta del valor anterior al nuevo (≈0,7 s) y muestra
 * brevemente la diferencia («+1», «−2») con un destello. Con `memoria`, al volver a la
 * página anima desde el último valor visto: así se nota el cambio hecho en otra pantalla.
 * Con prefers-reduced-motion el número cambia sin animación (la diferencia sí se indica).
 */
@Component({
  selector: 'app-numero-animado',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[class.is-cambio]': 'delta() !== 0',
    '[class.is-sube]': 'delta() > 0',
    '[class.is-baja]': 'delta() < 0',
    '[attr.data-valor]': 'valor()',
  },
  template: `
    <span class="na__valor num">{{ texto() }}</span>
    @if (delta() !== 0) {
      <span class="na__delta num" aria-hidden="true">{{ delta() > 0 ? '+' : '−' }}{{ deltaAbs() }}</span>
    }
  `,
  styles: `
    :host {
      position: relative;
      display: inline-flex;
      align-items: baseline;
      gap: 8px;
    }
    .na__valor {
      display: inline-block;
      transition: color var(--dur-slow) var(--ease);
    }
    :host(.is-sube) .na__valor {
      color: var(--c-success-text);
    }
    :host(.is-baja) .na__valor {
      color: var(--c-danger-text);
    }
    :host(.is-cambio) .na__valor {
      animation: na-pulso 700ms var(--ease);
    }
    .na__delta {
      padding: 1px 8px;
      border-radius: var(--r-pill);
      font-size: 0.42em;
      font-weight: 700;
      letter-spacing: 0;
      background: var(--c-success-bg);
      color: var(--c-success-text);
      animation: na-entrar 300ms var(--ease);
    }
    :host(.is-baja) .na__delta {
      background: var(--c-danger-bg);
      color: var(--c-danger-text);
    }
    @keyframes na-pulso {
      30% {
        transform: scale(1.12);
      }
    }
    @keyframes na-entrar {
      from {
        opacity: 0;
        transform: translateY(6px);
      }
    }
    @media (prefers-reduced-motion: reduce) {
      :host(.is-cambio) .na__valor,
      .na__delta {
        animation: none;
      }
    }
  `,
})
export class NumeroAnimado {
  readonly valor = input.required<number>();
  readonly memoria = input<string>();

  private readonly memorias = inject(MemoriaNumeros);
  private readonly mostrado = signal<number | null>(null);
  protected readonly delta = signal(0);
  protected readonly deltaAbs = computed(() => formato.format(Math.abs(this.delta())));
  protected readonly texto = computed(() => formato.format(Math.round(this.mostrado() ?? this.valor())));

  /** Último valor objetivo (no el intermedio de la animación). */
  private objetivo: number | undefined;
  private raf = 0;
  private temporizador: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    effect(() => {
      const nuevo = this.valor();
      untracked(() => {
        const clave = this.memoria();
        const anterior = this.objetivo ?? (clave ? this.memorias.valores.get(clave) : undefined);
        this.objetivo = nuevo;
        if (clave) this.memorias.valores.set(clave, nuevo);
        if (anterior === undefined || anterior === nuevo) {
          this.mostrado.set(nuevo);
          return;
        }
        this.animar(anterior, nuevo);
      });
    });
    inject(DestroyRef).onDestroy(() => {
      cancelAnimationFrame(this.raf);
      clearTimeout(this.temporizador);
    });
  }

  private animar(desde: number, hasta: number): void {
    cancelAnimationFrame(this.raf);
    clearTimeout(this.temporizador);
    this.delta.set(hasta - desde);
    desde = this.mostrado() ?? desde; // si había otra animación en curso, se sigue desde donde iba
    this.temporizador = setTimeout(() => this.delta.set(0), 2400);
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      this.mostrado.set(hasta);
      return;
    }
    const inicio = performance.now();
    const paso = (t: number) => {
      const k = Math.min(1, (t - inicio) / DURACION_MS);
      const suave = 1 - Math.pow(1 - k, 3); // ease-out cúbica
      this.mostrado.set(desde + (hasta - desde) * suave);
      if (k < 1) this.raf = requestAnimationFrame(paso);
    };
    this.raf = requestAnimationFrame(paso);
  }
}

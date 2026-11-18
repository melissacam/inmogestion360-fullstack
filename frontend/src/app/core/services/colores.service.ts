import { DOCUMENT } from '@angular/common';
import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';

/** Colores de la paleta (tokens CSS de `_tokens.scss`) ya resueltos para el tema activo. */
export interface Paleta {
  texto: string;
  texto2: string;
  texto3: string;
  borde: string;
  superficie: string;
  acento: string;
  salvia: string;
  arena: string;
  lavanda: string;
  info: string;
  exito: string;
  aviso: string;
  error: string;
  fuente: string;
  oscuro: boolean;
}

const VARIABLES: Record<Exclude<keyof Paleta, 'fuente' | 'oscuro'>, string> = {
  texto: '--c-text',
  texto2: '--c-text-2',
  texto3: '--c-text-3',
  borde: '--c-border',
  superficie: '--c-surface',
  acento: '--c-accent',
  salvia: '--c-sage',
  arena: '--c-sand',
  lavanda: '--c-lavender',
  info: '--c-info',
  exito: '--c-success',
  aviso: '--c-warning',
  error: '--c-danger',
};

/**
 * Paleta para lienzos (Chart.js no entiende `var(--…)`): lee los tokens CSS del <html>
 * y vuelve a leerlos cuando cambia el tema (atributo `data-theme` o preferencia del sistema),
 * así los gráficos se adaptan al modo oscuro sin recargar.
 */
@Injectable({ providedIn: 'root' })
export class ColoresService {
  private readonly document = inject(DOCUMENT);
  private readonly version = signal(0);

  readonly paleta = computed<Paleta>(() => {
    this.version();
    const html = this.document.documentElement;
    const estilos = getComputedStyle(html);
    const leer = (v: string) => estilos.getPropertyValue(v).trim();
    const valores = Object.fromEntries(Object.entries(VARIABLES).map(([k, v]) => [k, leer(v)])) as Omit<Paleta, 'fuente' | 'oscuro'>;
    return {
      ...valores,
      fuente: getComputedStyle(this.document.body).fontFamily,
      oscuro: estilos.colorScheme.includes('dark'),
    };
  });

  constructor() {
    const avisar = () => this.version.update((n) => n + 1);
    // El tema se aplica con <html data-theme>; el modo «sistema» depende de prefers-color-scheme.
    const observador = new MutationObserver(avisar);
    observador.observe(this.document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    const mq = matchMedia('(prefers-color-scheme: dark)');
    mq.addEventListener('change', avisar);
    inject(DestroyRef).onDestroy(() => {
      observador.disconnect();
      mq.removeEventListener('change', avisar);
    });
  }
}

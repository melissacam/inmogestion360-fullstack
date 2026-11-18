import { Directive, computed, input, signal } from '@angular/core';

export const IMG_PLACEHOLDER = '/img/placeholder.svg';

/**
 * `<img [src]="url" appImgFallback>`: si la imagen no carga (URL rota, sin red), muestra
 * un placeholder acorde a la paleta y añade la clase `is-fallback`.
 *
 * La directiva toma el control de `src` (input) y recuerda qué URL falló: si el mismo
 * <img> recibe después otra URL (visor de galería), vuelve a intentarlo al instante y
 * retira la marca, sin esperar a que la nueva imagen termine de cargar.
 * Si el propio placeholder fallara no hay bucle: ya no se reintenta.
 */
@Directive({
  selector: 'img[appImgFallback]',
  host: {
    '[src]': 'actual()',
    '[class.is-fallback]': 'fallida()',
    '(error)': 'alFallar()',
  },
})
export class ImgFallback {
  readonly src = input<string | null | undefined>('');
  /** Sustituto opcional; por defecto, el placeholder de la app. */
  readonly appImgFallback = input<string | ''>('');

  private readonly urlFallida = signal<string | null>(null);
  protected readonly fallida = computed(() => !!this.src() && this.urlFallida() === this.src());
  protected readonly actual = computed(() => (this.fallida() || !this.src() ? this.appImgFallback() || IMG_PLACEHOLDER : this.src()!));

  protected alFallar(): void {
    if (!this.fallida()) this.urlFallida.set(this.src() ?? null);
  }
}

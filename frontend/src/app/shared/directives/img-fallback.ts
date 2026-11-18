import { Directive, ElementRef, inject, input } from '@angular/core';

export const IMG_PLACEHOLDER = '/img/placeholder.svg';

/**
 * Si la imagen no carga (URL rota, sin red), la sustituye por un placeholder
 * acorde a la paleta. Evita bucles si el propio placeholder fallara.
 */
@Directive({
  selector: 'img[appImgFallback]',
  host: { '(error)': 'alFallar()' },
})
export class ImgFallback {
  readonly appImgFallback = input<string | ''>('');
  private readonly img = inject<ElementRef<HTMLImageElement>>(ElementRef).nativeElement;

  protected alFallar(): void {
    const sustituto = this.appImgFallback() || IMG_PLACEHOLDER;
    if (this.img.src.endsWith(sustituto)) return;
    this.img.src = sustituto;
    this.img.classList.add('is-fallback');
  }
}

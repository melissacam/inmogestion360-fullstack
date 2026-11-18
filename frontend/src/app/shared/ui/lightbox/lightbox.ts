import { ChangeDetectionStrategy, Component, computed, effect, input, model, viewChild, type ElementRef } from '@angular/core';
import type { Imagen } from '../../../core/models';
import { ImgFallback } from '../../directives/img-fallback';
import { ImgAnchoPipe } from '../../pipes/img-ancho.pipe';
import { Icon } from '../icon/icon';

/**
 * Visor de imágenes a pantalla completa (lightbox).
 * - `<dialog>` nativo en modo modal: foco atrapado, fondo inerte y, al cerrar,
 *   el foco vuelve al elemento que lo abrió.
 * - Teclado: ← / → navegan (circular), Inicio / Fin, Esc cierra. Deslizar en móvil.
 * - Contador "2 / 4" anunciado a lectores de pantalla.
 * - `indice` (model): `null` = cerrado; un número abre el visor en esa imagen.
 */
@Component({
  selector: 'app-lightbox',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon, ImgFallback, ImgAnchoPipe],
  template: `
    <dialog
      #dlg
      class="lb"
      [attr.aria-label]="titulo()"
      (cancel)="cerrar($event)"
      (click)="clickFondo($event)"
      (keydown)="teclado($event)"
      (touchstart)="inicioToque($event)"
      (touchend)="finToque($event)"
    >
      @if (actual(); as img) {
        <div class="lb__top">
          <span class="lb__counter num" aria-live="polite" aria-atomic="true">{{ indice()! + 1 }} / {{ imagenes().length }}</span>
          <button type="button" class="lb__btn" (click)="cerrar($event)" aria-label="Cerrar visor (Esc)" autofocus><app-icon name="x" /></button>
        </div>

        <figure class="lb__figure">
          <img class="lb__img" [src]="img.url" [alt]="img.descripcion || titulo()" appImgFallback />
          @if (img.descripcion) {
            <figcaption>{{ img.descripcion }}</figcaption>
          }
        </figure>

        @if (imagenes().length > 1) {
          <button type="button" class="lb__btn lb__nav lb__nav--prev" (click)="mover(-1)" aria-label="Imagen anterior (←)"><app-icon name="chevron-left" /></button>
          <button type="button" class="lb__btn lb__nav lb__nav--next" (click)="mover(1)" aria-label="Imagen siguiente (→)"><app-icon name="chevron-right" /></button>
          <div class="lb__thumbs">
            @for (t of imagenes(); track $index) {
              <button type="button" class="lb__thumb" [class.is-active]="$index === indice()" [attr.aria-current]="$index === indice() ? 'true' : null" [attr.aria-label]="'Ver imagen ' + ($index + 1)" (click)="indice.set($index)">
                <img [src]="t.url | imgAncho: 160" alt="" appImgFallback loading="lazy" />
              </button>
            }
          </div>
        }
      }
    </dialog>
  `,
  styleUrl: './lightbox.scss',
})
export class Lightbox {
  readonly imagenes = input.required<readonly Imagen[]>();
  readonly titulo = input('Galería de imágenes');
  readonly indice = model<number | null>(null);

  private readonly dlg = viewChild.required<ElementRef<HTMLDialogElement>>('dlg');
  protected readonly actual = computed(() => {
    const i = this.indice();
    return i === null ? null : (this.imagenes()[i] ?? null);
  });
  private toqueX: number | null = null;

  constructor() {
    effect(() => {
      const dialogo = this.dlg().nativeElement;
      const abierto = this.actual() !== null;
      if (abierto && !dialogo.open) dialogo.showModal();
      else if (!abierto && dialogo.open) dialogo.close();
    });
  }

  protected mover(paso: number): void {
    const n = this.imagenes().length;
    const i = this.indice();
    if (i !== null && n) this.indice.set((i + paso + n) % n);
  }

  protected teclado(e: KeyboardEvent): void {
    const acciones: Record<string, () => void> = {
      ArrowLeft: () => this.mover(-1),
      ArrowRight: () => this.mover(1),
      Home: () => this.indice.set(0),
      End: () => this.indice.set(this.imagenes().length - 1),
    };
    const accion = acciones[e.key];
    if (accion) {
      e.preventDefault();
      accion();
    }
  }

  protected cerrar(e: Event): void {
    e.preventDefault();
    this.indice.set(null);
  }

  /** Clic en el fondo oscuro (fuera de imagen y controles) = cerrar. */
  protected clickFondo(e: MouseEvent): void {
    const t = e.target as HTMLElement;
    if (t === this.dlg().nativeElement || t.classList.contains('lb__figure')) this.cerrar(e);
  }

  protected inicioToque(e: TouchEvent): void {
    this.toqueX = e.changedTouches[0]?.clientX ?? null;
  }

  protected finToque(e: TouchEvent): void {
    const fin = e.changedTouches[0]?.clientX;
    if (this.toqueX !== null && fin !== undefined && Math.abs(fin - this.toqueX) > 50) this.mover(fin < this.toqueX ? 1 : -1);
    this.toqueX = null;
  }
}

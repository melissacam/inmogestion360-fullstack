import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  afterRenderEffect,
  inject,
  signal,
  viewChild,
  viewChildren,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { FavoritosService } from '../../../core/services/favoritos.service';
import { DatosService } from '../../../core/state/datos.service';
import { Icon } from '../../ui/icon/icon';
import { Brand } from '../brand';
import { AuthService } from '../../../core/auth/auth.service';
import { ETIQUETA_ROL, iniciales } from '../../../core/auth/sesion';
import { navegacionVisible } from '../nav-items';
import { indiceNavActivo } from '../ruta-activa';
import { ThemeToggle } from '../theme-toggle';

/**
 * Barra superior flotante tipo píldora (liquid glass).
 * Escritorio: logo + enlaces con indicador activo deslizante + acciones.
 * Móvil (< 768 px): sólo logo y acciones; la navegación pasa a la tab bar inferior.
 * Fase B: enlaces según el rol, usuario y rol visibles, cerrar sesión / iniciar sesión.
 */
@Component({
  selector: 'app-navbar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Icon, Brand, ThemeToggle],
  templateUrl: './navbar.html',
  styleUrl: './navbar.scss',
})
export class Navbar {
  protected readonly items = navegacionVisible();
  protected readonly activo = indiceNavActivo(this.items);
  protected readonly auth = inject(AuthService);
  protected readonly etiquetaRol = ETIQUETA_ROL;
  protected readonly iniciales = iniciales;
  protected readonly datos = inject(DatosService);
  protected readonly favoritos = inject(FavoritosService);

  private readonly enlaces = viewChildren<ElementRef<HTMLAnchorElement>>('enlace');
  private readonly indicador = viewChild<ElementRef<HTMLLIElement>>('indicador');
  private readonly lista = viewChild<ElementRef<HTMLElement>>('lista');
  /** Cambia al redimensionar para volver a medir el indicador. */
  private readonly medida = signal(0);

  constructor() {
    // Posiciona el indicador bajo el enlace activo (se mide el DOM tras cada render relevante).
    afterRenderEffect({
      write: () => {
        this.medida();
        const ind = this.indicador()?.nativeElement;
        const enlace = this.enlaces()[this.activo()]?.nativeElement;
        if (!ind) return;
        if (!enlace || enlace.offsetWidth === 0) {
          ind.style.opacity = '0';
          return;
        }
        ind.style.opacity = '1';
        ind.style.width = `${enlace.offsetWidth}px`;
        ind.style.transform = `translateX(${enlace.offsetLeft}px)`;
      },
    });

    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      const el = this.lista()?.nativeElement;
      if (!el || typeof ResizeObserver === 'undefined') return;
      const ro = new ResizeObserver(() => this.medida.update((n) => n + 1));
      ro.observe(el);
      destroyRef.onDestroy(() => ro.disconnect());
    });
  }
}

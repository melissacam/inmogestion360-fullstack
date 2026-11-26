import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Icon } from '../../ui/icon/icon';
import { navegacionVisible } from '../nav-items';
import { indiceNavActivo } from '../ruta-activa';

/**
 * Tab bar inferior flotante estilo iOS (sólo < 768 px). Los items tienen el
 * mismo ancho, así que el indicador se desplaza con un simple translateX.
 */
@Component({
  selector: 'app-tab-bar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Icon],
  template: `
    <nav class="tabbar" aria-label="Navegación principal (móvil)" [style.--n]="items().length" [style.--i]="activo()">
      <span class="tabbar__indicator" [class.is-hidden]="activo() < 0" aria-hidden="true"></span>
      @for (item of items(); track item.ruta; let i = $index) {
        <a class="tabbar__item" [routerLink]="item.ruta" [class.is-active]="activo() === i" [attr.aria-current]="activo() === i ? 'page' : null" [attr.aria-label]="item.etiqueta">
          <app-icon [name]="item.icono" />
          <span aria-hidden="true">{{ item.corta }}</span>
        </a>
      }
    </nav>
  `,
  styleUrl: './tab-bar.scss',
})
export class TabBar {
  protected readonly items = navegacionVisible();
  protected readonly activo = indiceNavActivo(this.items);
}

import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { PreferenciasService, type Tema } from '../../core/services/preferencias.service';
import { Icon, type NombreIcono } from '../ui/icon/icon';

const INFO: Record<Tema, { icono: NombreIcono; nombre: string }> = {
  system: { icono: 'monitor', nombre: 'según el sistema' },
  light: { icono: 'sun', nombre: 'claro' },
  dark: { icono: 'moon', nombre: 'oscuro' },
};

@Component({
  selector: 'app-theme-toggle',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  template: `
    <button type="button" class="icon-btn" [attr.aria-label]="etiqueta()" [title]="etiqueta()" (click)="prefs.alternarTema()">
      <app-icon [name]="info().icono" />
    </button>
  `,
})
export class ThemeToggle {
  protected readonly prefs = inject(PreferenciasService);
  protected readonly info = computed(() => INFO[this.prefs.tema()]);
  protected readonly etiqueta = computed(() => `Tema ${this.info().nombre}. Pulsa para cambiar`);
}
